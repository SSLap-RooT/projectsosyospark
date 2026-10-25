import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { CommunityApplicationStatus, CommunityRole } from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { DATABASE_CLIENT } from '../tokens.js';

export interface CommunityApplicationRow {
  publicId: string;
  userId: string;
  role: CommunityRole;
  status: CommunityApplicationStatus;
  statement: string;
  experience: string | null;
  groupPublicId: string | null;
  groupSlug: string | null;
  groupName: string | null;
  groupId: string | null;
  provinceId: string | null;
  provinceName: string | null;
  provinceSlug: string | null;
  districtId: string | null;
  districtName: string | null;
  districtSlug: string | null;
  reviewReason: string | null;
  createdAt: Date | string;
  decidedAt: Date | string | null;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  accountStatus: 'active' | 'suspended' | 'disabled';
  applicantProvinceName: string | null;
  applicantDistrictName: string | null;
}

export interface CommunityAssignmentRow {
  publicId: string;
  userId: string;
  role: CommunityRole;
  groupId: string | null;
  groupPublicId: string | null;
  groupSlug: string | null;
  groupName: string | null;
  provinceId: string | null;
  provinceName: string | null;
  provinceSlug: string | null;
  districtId: string | null;
  districtName: string | null;
  districtSlug: string | null;
  createdAt: Date | string;
}

export interface GroupSpokespersonRow {
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
}

@Injectable()
export class GovernanceRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async findPendingDuplicate(params: {
    userId: string;
    role: CommunityRole;
    groupId: string | null;
    provinceId: string | null;
    districtId: string | null;
  }) {
    const rows = await this.database.sql<{ public_id: string }[]>`
      select public_id
      from community_role_applications
      where user_id = ${params.userId}
        and role = ${params.role}
        and status = 'pending'
        and coalesce(group_id, '00000000-0000-0000-0000-000000000000') =
          coalesce(${params.groupId}::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
        and coalesce(province_id, '00000000-0000-0000-0000-000000000000') =
          coalesce(${params.provinceId}::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
        and coalesce(district_id, '00000000-0000-0000-0000-000000000000') =
          coalesce(${params.districtId}::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
      limit 1
    `;
    return rows[0] ?? null;
  }

  async findActiveAssignment(params: {
    userId: string;
    role: CommunityRole;
    groupId?: string | null;
    provinceId?: string | null;
    districtId?: string | null;
  }) {
    const rows = await this.database.sql<{ public_id: string; group_id: string | null }[]>`
      select public_id, group_id
      from community_role_assignments
      where user_id = ${params.userId}
        and role = ${params.role}
        and active = true
        and revoked_at is null
        and (${params.groupId ?? null}::uuid is null or group_id = ${params.groupId ?? null}::uuid)
        and (${params.provinceId ?? null}::uuid is null or province_id = ${params.provinceId ?? null}::uuid)
        and (${params.districtId ?? null}::uuid is null or district_id = ${params.districtId ?? null}::uuid)
      limit 1
    `;
    return rows[0] ?? null;
  }

  async isGroupRepresentative(userId: string, groupId: string) {
    const rows = await this.database.sql<{ ok: boolean }[]>`
      select true as ok
      from community_role_assignments
      where user_id = ${userId}
        and role = 'group_representative'
        and group_id = ${groupId}
        and active = true
        and revoked_at is null
      limit 1
    `;
    return Boolean(rows[0]);
  }

  async listGroupSpokespersons(groupId: string) {
    return this.database.sql<GroupSpokespersonRow[]>`
      select up.username, up.first_name as "firstName", up.last_name as "lastName",
        up.hide_last_name as "hideLastName", up.avatar_key as "avatarKey"
      from community_role_assignments cra
      join user_profiles up on up.user_id = cra.user_id
      where cra.group_id = ${groupId}
        and cra.role = 'group_representative'
        and cra.active = true
        and cra.revoked_at is null
      order by cra.created_at asc
    `;
  }

  async resolveGroupBySlug(slug: string) {
    const rows = await this.database.sql<
      {
        id: string;
        publicId: string;
        slug: string;
        name: string;
        status: string;
        provinceId: string;
        districtId: string | null;
      }[]
    >`
      select id, public_id as "publicId", slug, name, status,
        province_id as "provinceId", district_id as "districtId"
      from groups where slug = ${slug} limit 1
    `;
    return rows[0] ?? null;
  }

  async activeGroupMembership(userId: string, groupId: string) {
    const rows = await this.database.sql<{ role: string; status: string }[]>`
      select role, status from group_memberships
      where user_id = ${userId} and group_id = ${groupId} and status = 'active'
      limit 1
    `;
    return rows[0] ?? null;
  }

  async createApplication(params: {
    userId: string;
    role: CommunityRole;
    groupId: string | null;
    provinceId: string | null;
    districtId: string | null;
    statement: string;
    experience: string | null;
  }) {
    const rows = await this.database.sql<{ public_id: string }[]>`
      insert into community_role_applications (
        user_id, role, group_id, province_id, district_id, statement, experience
      )
      values (
        ${params.userId}, ${params.role}, ${params.groupId}, ${params.provinceId},
        ${params.districtId}, ${params.statement}, ${params.experience}
      )
      returning public_id
    `;
    return rows[0]?.public_id ?? null;
  }

  async listMine(userId: string, limit: number, cursor?: string) {
    return this.database.sql<CommunityApplicationRow[]>`
      ${this.applicationSelect()}
      where a.user_id = ${userId}
        and (${cursor ?? null}::uuid is null or a.public_id < ${cursor ?? null}::uuid)
      order by a.created_at desc, a.public_id desc
      limit ${limit}
    `;
  }

  async listPendingForAdmin(params: {
    limit: number;
    scope: ViewerScope;
    cursor?: string;
    role?: CommunityRole;
    status?: CommunityApplicationStatus;
  }) {
    return this.database.sql<CommunityApplicationRow[]>`
      ${this.applicationSelect()}
      where (${params.status ?? 'pending'}::community_application_status is null
          or a.status = ${params.status ?? 'pending'})
        and (${params.role ?? null}::community_role is null or a.role = ${params.role ?? null})
        and (${params.cursor ?? null}::uuid is null or a.public_id < ${params.cursor ?? null}::uuid)
        and ${this.applicationScopeWhere(params.scope)}
      order by a.created_at desc, a.public_id desc
      limit ${params.limit}
    `;
  }

  async findApplicationByPublicId(publicId: string) {
    const rows = await this.database.sql<CommunityApplicationRow[]>`
      ${this.applicationSelect()}
      where a.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async findApplicationForAdminByPublicId(publicId: string, scope: ViewerScope) {
    const rows = await this.database.sql<CommunityApplicationRow[]>`
      ${this.applicationSelect()}
      where a.public_id = ${publicId}
        and ${this.applicationScopeWhere(scope)}
      limit 1
    `;
    return rows[0] ?? null;
  }

  private applicationScopeWhere(scope: ViewerScope) {
    if (scope.platformRole === 'super_admin') return this.database.sql`true`;
    if (scope.platformRole === 'province_admin') {
      return this.database.sql`(
        a.province_id = ${scope.adminProvinceId}
        or exists (
          select 1 from groups gs
          where gs.id = a.group_id and gs.province_id = ${scope.adminProvinceId}
        )
      )`;
    }
    if (scope.platformRole === 'district_admin') {
      return this.database.sql`(
        a.district_id = ${scope.adminDistrictId}
        or exists (
          select 1 from groups gs
          where gs.id = a.group_id and gs.district_id = ${scope.adminDistrictId}
        )
      )`;
    }
    return this.database.sql`false`;
  }

  async approveApplication(params: {
    publicId: string;
    adminUserId: string;
    reason: string | null;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const application = (
        await sql<
          {
            id: string;
            user_id: string;
            role: CommunityRole;
            status: CommunityApplicationStatus;
            group_id: string | null;
            province_id: string | null;
            district_id: string | null;
          }[]
        >`
          select id, user_id, role, status, group_id, province_id, district_id
          from community_role_applications
          where public_id = ${params.publicId}
          for update
        `
      )[0];
      if (!application || application.status !== 'pending') return null;
      await this.assignRegionalRole(sql, {
        userId: application.user_id,
        adminUserId: params.adminUserId,
        role: application.role,
        provinceId: application.province_id,
        districtId: application.district_id,
        timestamp,
      });
      await sql`
        update community_role_applications
        set status = 'approved',
            reviewed_by_user_id = ${params.adminUserId},
            review_reason = ${params.reason},
            decided_at = ${timestamp},
            updated_at = ${timestamp}
        where id = ${application.id}
      `;
      const assignment = (
        await sql<{ public_id: string }[]>`
          insert into community_role_assignments (
            user_id, role, group_id, province_id, district_id,
            assigned_by_user_id, application_id, active, created_at
          )
          values (
            ${application.user_id}, ${application.role}, ${application.group_id},
            ${application.province_id}, ${application.district_id},
            ${params.adminUserId}, ${application.id}, true, ${timestamp}
          )
          returning public_id
        `
      )[0];
      if (application.role === 'group_representative' && application.group_id) {
        const membership = (
          await sql<{ id: string; role: string }[]>`
            select id, role from group_memberships
            where group_id = ${application.group_id} and user_id = ${application.user_id} and status = 'active'
            limit 1
            for update
          `
        )[0];
        await sql`update community_role_assignments
          set previous_group_role = ${membership?.role ?? 'member'}::group_membership_role,
            group_role_managed = ${!membership || !['owner', 'admin'].includes(membership.role)}
          where public_id = ${assignment?.public_id ?? null}`;
        if (membership) {
          if (membership.role !== 'owner') {
            await sql`
              update group_memberships
              set role = 'admin', updated_at = ${timestamp}
              where id = ${membership.id}
            `;
          }
        } else {
          await sql`
            insert into group_memberships (group_id, user_id, role, status, joined_at, created_at, updated_at)
            values (${application.group_id}, ${application.user_id}, 'admin', 'active', ${timestamp}, ${timestamp}, ${timestamp})
          `;
          await sql`
            update groups set member_count = member_count + 1, updated_at = ${timestamp}
            where id = ${application.group_id}
          `;
        }
      }
      return assignment?.public_id ?? null;
    });
  }

  async rejectApplication(params: {
    publicId: string;
    adminUserId: string;
    reason: string;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    const rows = await this.database.sql<{ public_id: string }[]>`
      update community_role_applications
      set status = 'rejected',
          reviewed_by_user_id = ${params.adminUserId},
          review_reason = ${params.reason},
          decided_at = ${timestamp},
          updated_at = ${timestamp}
      where public_id = ${params.publicId} and status = 'pending'
      returning public_id
    `;
    return rows[0]?.public_id ?? null;
  }

  async assignRole(params: {
    userId: string;
    adminUserId: string;
    role: CommunityRole;
    groupId: string | null;
    provinceId: string | null;
    districtId: string | null;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      await this.assignRegionalRole(sql, { ...params, timestamp });
      const assignment = (
        await sql<{ public_id: string }[]>`
          insert into community_role_assignments (
            user_id, role, group_id, province_id, district_id,
            assigned_by_user_id, active, created_at
          )
          values (
            ${params.userId}, ${params.role}, ${params.groupId},
            ${params.provinceId}, ${params.districtId},
            ${params.adminUserId}, true, ${timestamp}
          )
          returning public_id
        `
      )[0];
      if (params.role === 'group_representative' && params.groupId) {
        const membership = (
          await sql<{ id: string; role: string }[]>`
            select id, role from group_memberships
            where group_id = ${params.groupId} and user_id = ${params.userId} and status = 'active'
            limit 1
            for update
          `
        )[0];
        await sql`update community_role_assignments
          set previous_group_role = ${membership?.role ?? 'member'}::group_membership_role,
            group_role_managed = ${!membership || !['owner', 'admin'].includes(membership.role)}
          where public_id = ${assignment?.public_id ?? null}`;
        if (membership) {
          if (membership.role !== 'owner') {
            await sql`
              update group_memberships
              set role = 'admin', updated_at = ${timestamp}
              where id = ${membership.id}
            `;
          }
        } else {
          await sql`
            insert into group_memberships (group_id, user_id, role, status, joined_at, created_at, updated_at)
            values (${params.groupId}, ${params.userId}, 'admin', 'active', ${timestamp}, ${timestamp}, ${timestamp})
          `;
          await sql`
            update groups set member_count = member_count + 1, updated_at = ${timestamp}
            where id = ${params.groupId}
          `;
        }
      }
      return assignment?.public_id ?? null;
    });
  }

  private async assignRegionalRole(
    sql: TransactionSql,
    params: {
      userId: string;
      adminUserId: string;
      role: CommunityRole;
      provinceId: string | null;
      districtId: string | null;
      timestamp: string;
    },
  ) {
    if (params.role === 'group_representative') return;
    if (params.userId === params.adminUserId) {
      throw new HttpException({ code: 'COMMUNITY_SELF_ASSIGN_FORBIDDEN' }, 403);
    }
    const admins = await sql`
      select pra.id from platform_role_assignments pra
      join users u on u.id = pra.user_id and u.status = 'active'
      where pra.user_id = ${params.adminUserId} and pra.role = 'super_admin'
        and pra.active = true and pra.revoked_at is null
      for share of pra, u
    `;
    if (!admins.length) throw new HttpException({ code: 'SUPER_ADMIN_ONLY' }, 403);
    const users =
      await sql`select id from users where id = ${params.userId} and status = 'active' for share`;
    if (!users.length) throw new HttpException({ code: 'COMMUNITY_APPLY_FORBIDDEN' }, 403);
    const regions = await sql`
      select p.id from provinces p
      where p.id = ${params.provinceId}
        and (${params.role} = 'province_representative' or exists (
          select 1 from districts d where d.id = ${params.districtId} and d.province_id = p.id
        ))
    `;
    if (!regions.length) throw new HttpException({ code: 'COMMUNITY_SCOPE_MISMATCH' }, 400);
    const platformRole =
      params.role === 'province_representative' ? 'province_admin' : 'district_admin';
    await sql`
      insert into platform_role_assignments (
        user_id, role, province_id, district_id, assigned_by_user_id, created_at
      ) values (
        ${params.userId}, ${platformRole}, ${params.provinceId},
        ${params.role === 'province_representative' ? null : params.districtId},
        ${params.adminUserId}, ${params.timestamp}
      )
      on conflict do nothing
    `;
  }

  async listAssignments(userId: string) {
    return this.database.sql<CommunityAssignmentRow[]>`
      select cra.public_id as "publicId", cra.user_id as "userId", cra.role,
        cra.group_id as "groupId", g.public_id as "groupPublicId", g.slug as "groupSlug", g.name as "groupName",
        cra.province_id as "provinceId", p.name as "provinceName", p.slug as "provinceSlug",
        cra.district_id as "districtId", d.name as "districtName", d.slug as "districtSlug",
        cra.created_at as "createdAt"
      from community_role_assignments cra
      left join groups g on g.id = cra.group_id
      left join provinces p on p.id = cra.province_id
      left join districts d on d.id = cra.district_id
      where cra.user_id = ${userId} and cra.active = true and cra.revoked_at is null
      order by cra.created_at desc
    `;
  }

  async countPendingApplications() {
    const rows = await this.database.sql<{ count: number }[]>`
      select count(*)::int as count from community_role_applications where status = 'pending'
    `;
    return rows[0]?.count ?? 0;
  }

  async insertAudit(
    actorUserId: string,
    action: string,
    targetPublicId: string,
    metadata: Record<string, unknown>,
  ) {
    await this.database.sql`
      insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
      values (
        ${actorUserId}, ${action}, 'community_application', ${targetPublicId},
        ${JSON.stringify(metadata)}::jsonb,
        ${auditScopeColumns(this.database.sql, actorUserId)}
      )
    `;
  }

  private applicationSelect() {
    return this.database.sql`
      select
        a.public_id as "publicId",
        a.user_id as "userId",
        a.role,
        a.status,
        a.statement,
        a.experience,
        g.public_id as "groupPublicId",
        g.slug as "groupSlug",
        g.name as "groupName",
        a.group_id as "groupId",
        a.province_id as "provinceId",
        p.name as "provinceName",
        p.slug as "provinceSlug",
        a.district_id as "districtId",
        d.name as "districtName",
        d.slug as "districtSlug",
        a.review_reason as "reviewReason",
        a.created_at as "createdAt",
        a.decided_at as "decidedAt",
        up.username,
        up.first_name as "firstName",
        up.last_name as "lastName",
        up.hide_last_name as "hideLastName",
        up.avatar_key as "avatarKey",
        u.status as "accountStatus",
        ap.name as "applicantProvinceName",
        ad.name as "applicantDistrictName"
      from community_role_applications a
      join users u on u.id = a.user_id
      join user_profiles up on up.user_id = a.user_id
      left join groups g on g.id = a.group_id
      left join provinces p on p.id = a.province_id
      left join districts d on d.id = a.district_id
      left join user_locations ul on ul.user_id = a.user_id and ul.is_active = true
      left join provinces ap on ap.id = ul.province_id
      left join districts ad on ad.id = ul.district_id
    `;
  }
}
