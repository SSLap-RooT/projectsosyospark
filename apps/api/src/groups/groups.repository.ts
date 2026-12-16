import { HttpException, Inject, Injectable } from '@nestjs/common';
import type {
  GroupMembershipRole,
  GroupStatus,
  UpdateGroupCategoryRequest,
  AdminGroupsQuery,
  AdminGroupUpdate,
} from '@sosyospark/contracts';
import type { DatabaseClient, PublicationNotification } from '@sosyospark/database';
import { NotificationsService } from '../notifications/notifications.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { canAdminModerateGroup } from './group-policy.js';
import {
  resolveGroupInterests,
  saveGroupInterests,
  saveAdminNewsInterest,
  type GroupInterestSelection,
} from './group-interest-profile.js';

export interface GroupRow {
  id: string;
  publicId: string;
  slug: string;
  name: string;
  description: string;
  categorySlug: string;
  categoryNameKey: string;
  interestCategoryPublicId?: string | null;
  interestReviewRequired?: boolean;
  interests?: { publicId: string; slug: string; name: string; adminAssigned?: boolean }[];
  creatorUserId: string;
  provinceId: string;
  districtId: string | null;
  scope: 'province' | 'district';
  status: GroupStatus;
  memberCount: number;
  postCount: number;
  avatarKey: string | null;
  coverKey: string | null;
  rejectionReason: string | null;
  submittedAt: Date | string | null;
  approvedAt: Date | string | null;
  createdAt: Date | string;
  viewerRole: GroupMembershipRole | null;
  viewerStatus: 'active' | 'removed' | 'left' | 'banned' | null;
}

export interface GroupMemberRow {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  role: GroupMembershipRole;
  status: 'active' | 'removed' | 'left' | 'banned';
  joinedAt: Date | string;
}

@Injectable()
export class GroupsRepository {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async categories() {
    return this.database.sql<{ slug: string; nameKey: string }[]>`
      select slug, name_key as "nameKey" from (
        select slug, name as name_key, position from interest_categories where active
        union all
        select gc.slug, gc.name_key, gc.position from group_categories gc where gc.active
          and not exists(select 1 from interest_categories ic where ic.slug = gc.slug)
          and (not exists(select 1 from groups g where g.category_id = gc.id)
            or exists(select 1 from groups g where g.category_id = gc.id and g.interest_category_id is null))
      ) categories order by position asc, slug asc
    `;
  }

  async createGroup(params: {
    scope: ViewerScope;
    name: string;
    description: string;
    categorySlug?: string;
    interestCategoryPublicId: string;
    interestPublicIds: string[];
    groupScope: 'province' | 'district';
    slug: string;
    now: Date;
  }): Promise<string | null> {
    const timestamp = params.now.toISOString();
    const districtId = params.groupScope === 'district' ? params.scope.districtId : null;
    return this.database.sql.begin(async (sql) => {
      const profile = await resolveGroupInterests(sql, params);
      if (!profile) throw new HttpException({ code: 'GROUP_INTERESTS_REQUIRED' }, 400);
      const inserted = await sql<{ id: string; public_id: string }[]>`
        insert into groups (
          slug, name, description, category_id, creator_user_id, province_id, district_id,
          scope, status, member_count, created_at, updated_at
        )
        values (
          ${params.slug}, ${params.name}, ${params.description}, ${profile.legacyCategoryId},
          ${params.scope.userId}, ${params.scope.provinceId}, ${districtId},
          ${params.groupScope}, 'draft', 1, ${timestamp}, ${timestamp}
        )
        returning id, public_id
      `;
      const group = inserted[0];
      if (!group) return null;
      await saveGroupInterests(sql, group.id, profile);
      await sql`
        insert into group_memberships (group_id, user_id, role, status, joined_at, created_at, updated_at)
        values (${group.id}, ${params.scope.userId}, 'owner', 'active', ${timestamp}, ${timestamp}, ${timestamp})
      `;
      await sql`
        insert into group_channels (group_id, slug, name, is_default, created_by_user_id, created_at, updated_at)
        values (${group.id}, 'genel', 'genel', true, ${params.scope.userId}, ${timestamp}, ${timestamp})
      `;
      await sql`
        insert into group_status_history (group_id, from_status, to_status, actor_user_id, created_at)
        values (${group.id}, null, 'draft', ${params.scope.userId}, ${timestamp})
      `;
      return group.public_id;
    });
  }

  async listVisible(
    scope: ViewerScope,
    params: {
      limit: number;
      cursor?: string;
      category?: string;
      recommended?: boolean;
      q?: string;
    },
  ) {
    return this.database.sql<GroupRow[]>`
      ${this.baseSelect(scope.userId)}
      where g.status = 'active'
        and g.province_id = ${scope.provinceId}
        and (g.scope = 'province' or (g.scope = 'district' and g.district_id = ${scope.districtId}))
        and (${params.recommended ?? false} = false or viewer_matches_group_interests(${scope.userId}, g.id) or not exists (
          select 1 from groups candidate join group_categories category on category.id = candidate.category_id
          left join interest_categories candidate_category on candidate_category.id = candidate.interest_category_id
          where candidate.status = 'active' and candidate.province_id = ${scope.provinceId}
            and (candidate.scope = 'province' or candidate.district_id = ${scope.districtId})
            and (${params.category ?? null}::text is null or coalesce(candidate_category.slug, category.slug) = ${params.category ?? null})
            and viewer_matches_group_interests(${scope.userId}, candidate.id)
        ))
        and (${params.category ?? null}::text is null or coalesce(ic.slug, gc.slug) = ${params.category ?? null})
        and (${params.cursor ?? null}::uuid is null or (g.created_at,g.public_id) < (select created_at,public_id from groups where public_id=${params.cursor ?? null}::uuid))
 and (${params.q ?? null}::text is null or strpos(lower(translate(g.name,'İI','iı')),lower(translate(${params.q ?? null}::text,'İI','iı'))) > 0)
      order by g.created_at desc, g.public_id desc
      limit ${params.limit}
    `;
  }

  async findVisibleByPublicIds(scope: ViewerScope, publicIds: readonly string[]) {
    if (publicIds.length === 0) {
      return [];
    }
    return this.database.sql<GroupRow[]>`
      ${this.baseSelect(scope.userId)}
      where g.status = 'active'
        and g.province_id = ${scope.provinceId}
        and (g.scope = 'province' or (g.scope = 'district' and g.district_id = ${scope.districtId}))
        and g.public_id = any(${publicIds}::uuid[])
    `;
  }

  async listMine(userId: string, limit: number, cursor?: string) {
    return this.database.sql<GroupRow[]>`
      ${this.baseSelect(userId)}
      where (
          g.creator_user_id = ${userId}
          or (gm.status = 'active' and g.status = 'active')
          or (gm.status = 'active' and gm.role in ('owner', 'admin'))
        )
        and (${cursor ?? null}::uuid is null or (g.created_at,g.public_id)<(select created_at,public_id from groups where public_id=${cursor ?? null}::uuid))
      order by g.created_at desc, g.public_id desc
      limit ${limit}
    `;
  }

  async listPendingForAdmin(scope: ViewerScope, limit: number, cursor?: string) {
    return this.database.sql<GroupRow[]>`
      ${this.baseSelect(scope.userId)}
      where g.status = 'pending_approval'
        and (
          ${scope.platformRole} = 'super_admin'
          or (${scope.platformRole} = 'province_admin' and g.province_id = ${scope.adminProvinceId})
          or (${scope.platformRole} = 'district_admin' and g.scope = 'district' and g.province_id = ${scope.adminProvinceId} and g.district_id = ${scope.adminDistrictId})
        )
        and (${cursor ?? null}::uuid is null or g.public_id < ${cursor ?? null}::uuid)
      order by g.submitted_at desc nulls last, g.public_id desc
      limit ${limit}
    `;
  }

  async listForAdmin(scope: ViewerScope, query: AdminGroupsQuery) {
    return this.database.sql<GroupRow[]>`
      ${this.baseSelect(scope.userId)}
      where (
        ${scope.platformRole} = 'super_admin'
        or (${scope.platformRole} = 'province_admin' and g.province_id = ${scope.adminProvinceId})
        or (${scope.platformRole} = 'district_admin' and g.scope = 'district' and g.province_id = ${scope.adminProvinceId} and g.district_id = ${scope.adminDistrictId})
      )
      and (${query.status ?? null}::text is null or g.status::text = ${query.status ?? null})
      and (${query.reviewRequired ?? false} = false or g.interest_review_required)
      and (${query.cursor ?? null}::uuid is null or g.public_id < ${query.cursor ?? null}::uuid)
      order by g.public_id desc limit ${query.limit + 1}
    `;
  }

  async adminUpdate(scope: ViewerScope, publicId: string, input: AdminGroupUpdate) {
    return this.database.sql.begin(async (sql) => {
      const [group] = await sql<GroupRow[]>`
        ${this.baseSelect(scope.userId)} where g.public_id = ${publicId} for update of g
      `;
      if (!group) throw new HttpException({ code: 'GROUP_NOT_FOUND' }, 404);
      if (!canAdminModerateGroup(scope, group))
        throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
      if (['archived', 'suspended'].includes(group.status))
        throw new HttpException({ code: 'GROUP_READ_ONLY' }, 409);
      const profile = await resolveGroupInterests(sql, input);
      const [category] = profile
        ? [{ id: profile.legacyCategoryId }]
        : input.categorySlug
          ? await sql<
              { id: string }[]
            >`select id from group_categories where slug = ${input.categorySlug} and active = true`
          : [];
      if (input.categorySlug && !category)
        throw new HttpException({ code: 'GROUP_CATEGORY_NOT_FOUND' }, 400);
      await sql`
        update groups set name = ${input.name ?? group.name}, description = ${input.description ?? group.description},
          category_id = coalesce(${category?.id ?? null}::uuid, category_id), updated_at = now()
        where id = ${group.id}
      `;
      if (profile) await saveGroupInterests(sql, group.id, profile);
      else if (input.categorySlug && input.categorySlug !== group.categorySlug) {
        await sql`delete from group_interest_links where group_id = ${group.id} and not admin_assigned`;
        await sql`update groups set interest_category_id = null, interest_review_required = true where id = ${group.id}`;
      }
      if (input.newsInterestPublicId !== undefined)
        await saveAdminNewsInterest(sql, group.id, input.newsInterestPublicId);
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, 'group.update', 'group', ${publicId},
          ${JSON.stringify({ fields: Object.keys(input), provinceId: group.provinceId, districtId: group.districtId })}::jsonb,
          ${auditScopeColumns(sql, scope.userId)})
      `;
    });
  }

  async findBySlugForViewer(scope: ViewerScope, slug: string, includeInactiveOwn = false) {
    const rows = await this.database.sql<GroupRow[]>`
      ${this.baseSelect(scope.userId)}
      where g.slug = ${slug}
        and (
          (g.status = 'active' and g.province_id = ${scope.provinceId}
            and (g.scope = 'province' or (g.scope = 'district' and g.district_id = ${scope.districtId})))
          or (${includeInactiveOwn} and gm.status = 'active' and gm.role in ('owner', 'admin'))
        )
      limit 1
    `;
    return rows[0] ?? null;
  }

  async listSpokespersons(groupId: string) {
    const rows = await this.database.sql<
      {
        username: string;
        firstName: string;
        lastName: string;
        hideLastName: boolean;
        avatarKey: string | null;
      }[]
    >`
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
    return rows.map((row) => ({
      username: row.username,
      displayName: row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`,
      avatarKey: row.avatarKey,
      role: 'group_representative' as const,
    }));
  }

  async findByPublicIdForAdmin(publicId: string, adminUserId: string) {
    const rows = await this.database.sql<GroupRow[]>`
      ${this.baseSelect(adminUserId)}
      where g.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async updateGroup(
    slug: string,
    values: GroupInterestSelection &
      Partial<{
        name: string;
        description: string;
        categorySlug: string;
        scope: 'province' | 'district';
      }>,
    viewerScope: ViewerScope,
    now: Date,
  ) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const group = (await this.findBySlugForViewer(viewerScope, slug, true)) as GroupRow | null;
      if (!group) return null;
      const profile = await resolveGroupInterests(sql, values);
      const category = profile
        ? { id: profile.legacyCategoryId }
        : values.categorySlug
          ? (
              await sql<
                { id: string }[]
              >`select id from group_categories where slug = ${values.categorySlug} and active = true limit 1`
            )[0]
          : null;
      if (values.categorySlug && !category) return null;
      const districtId =
        values.scope === 'district'
          ? viewerScope.districtId
          : values.scope === 'province'
            ? null
            : group.districtId;
      const rows = await sql<{ public_id: string }[]>`
        update groups
        set
          name = coalesce(${values.name ?? null}, name),
          description = coalesce(${values.description ?? null}, description),
          category_id = coalesce(${category?.id ?? null}::uuid, category_id),
          scope = coalesce(${values.scope ?? null}::group_scope, scope),
          province_id = ${viewerScope.provinceId},
          district_id = ${districtId},
          updated_at = ${timestamp}
        where id = ${group.id}
        returning public_id
      `;
      if (profile) await saveGroupInterests(sql, group.id, profile);
      else if (values.categorySlug && values.categorySlug !== group.categorySlug) {
        await sql`delete from group_interest_links where group_id = ${group.id} and not admin_assigned`;
        await sql`update groups set interest_category_id = null, interest_review_required = true where id = ${group.id}`;
      }
      return rows[0]?.public_id ?? null;
    });
  }

  async transitionGroup(params: {
    groupId: string;
    actorUserId: string;
    toStatus: GroupStatus;
    reason?: string;
    now: Date;
    adminScope?: ViewerScope;
    adminAction?: 'reactivate';
  }) {
    const timestamp = params.now.toISOString();
    let delivered: PublicationNotification[] = [];
    const result = await this.database.sql.begin(async (sql) => {
      if (params.adminScope) {
        const [group] = await sql<
          GroupRow[]
        >`${this.baseSelect(params.actorUserId)} where g.id = ${params.groupId} for update of g`;
        if (!group) throw new HttpException({ code: 'GROUP_NOT_FOUND' }, 404);
        if (!canAdminModerateGroup(params.adminScope, group))
          throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
        if (params.adminAction === 'reactivate') {
          if (group.status !== 'archived' || params.toStatus !== 'active')
            throw new HttpException({ code: 'GROUP_INVALID_TRANSITION' }, 409);
        } else {
          if (group.status === 'archived')
            throw new HttpException({ code: 'GROUP_READ_ONLY' }, 409);
          if (params.toStatus !== 'archived' && group.status !== 'pending_approval') {
            throw new HttpException({ code: 'GROUP_INVALID_TRANSITION' }, 409);
          }
        }
        await sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (${params.actorUserId}, ${params.adminAction === 'reactivate' ? 'group.reactivate' : params.toStatus === 'archived' ? 'group.remove' : 'group.moderate'}, 'group', ${group.publicId},
            ${JSON.stringify({ reason: params.reason, fromStatus: group.status, toStatus: params.toStatus, provinceId: group.provinceId, districtId: group.districtId })}::jsonb,
            ${auditScopeColumns(sql, params.actorUserId)})
        `;
        const managers = await sql<{ user_id: string }[]>`
          select user_id from group_memberships
          where group_id = ${group.id} and status = 'active' and role in ('owner', 'admin')
        `;
        delivered = await this.notifications.createDecisionInTransaction(sql, {
          recipientUserIds: [group.creatorUserId, ...managers.map((row) => row.user_id)].filter(
            (id): id is string => typeof id === 'string',
          ),
          actorUserId: params.actorUserId,
          type: 'group_membership',
          entityType: 'group',
          entityPublicId: group.publicId,
          decision: params.toStatus,
          reason: params.reason ?? null,
          title: group.name,
          targetPath: `/gruplar/${group.slug}/yonet`,
          dedupeKey: `group-review:${group.publicId}:${params.toStatus}:${timestamp}`,
        });
      }
      const rows = await sql<
        { status: GroupStatus }[]
      >`select status from groups where id = ${params.groupId} for update`;
      const previous = rows[0]?.status;
      if (!previous) return false;
      await sql`
        update groups
        set status = ${params.toStatus}, rejection_reason = ${params.reason ?? null},
            submitted_at = case when ${params.toStatus} = 'pending_approval' then ${timestamp} else submitted_at end,
            approved_at = case when ${params.toStatus} = 'active' then ${timestamp} else approved_at end,
            approved_by_user_id = case when ${params.toStatus} = 'active' then ${params.actorUserId}::uuid else approved_by_user_id end,
            updated_at = ${timestamp}
        where id = ${params.groupId}
      `;
      await sql`
        insert into group_status_history (group_id, from_status, to_status, actor_user_id, reason, created_at)
        values (${params.groupId}, ${previous}, ${params.toStatus}, ${params.actorUserId}, ${params.reason ?? null}, ${timestamp})
      `;
      return true;
    });
    this.notifications.announceCommitted(delivered);
    return result;
  }

  async join(slug: string, scope: ViewerScope, now: Date): Promise<true | false | 'banned'> {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const group = await sql<{ id: string }[]>`
        select id from groups
        where slug = ${slug} and status = 'active' and province_id = ${scope.provinceId}
          and (scope = 'province' or (scope = 'district' and district_id = ${scope.districtId}))
        limit 1
      `;
      if (!group[0]) return false;
      const existing = await sql<{ id: string; status: string }[]>`
        select id, status from group_memberships
        where group_id = ${group[0].id} and user_id = ${scope.userId}
        order by created_at desc
        limit 1
      `;
      if (existing[0]?.status === 'active') return true;
      const ban = await sql<{ id: string }[]>`
        select id from group_bans
        where group_id = ${group[0].id}
          and user_id = ${scope.userId}
          and lifted_at is null
          and (expires_at is null or expires_at > ${timestamp}::timestamptz)
        limit 1
      `;
      if (ban[0]) return 'banned';
      await sql`
        insert into group_memberships (group_id, user_id, role, status, joined_at, created_at, updated_at)
        values (${group[0].id}, ${scope.userId}, 'member', 'active', ${timestamp}, ${timestamp}, ${timestamp})
      `;
      await sql`update groups set member_count = member_count + 1, updated_at = ${timestamp} where id = ${group[0].id}`;
      return true;
    });
  }

  async leave(slug: string, userId: string, now: Date) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const memberships = await sql<{ id: string; group_id: string; role: GroupMembershipRole }[]>`
        select gm.id, gm.group_id, gm.role
        from group_memberships gm
        join groups g on g.id = gm.group_id
        where g.slug = ${slug} and gm.user_id = ${userId} and gm.status = 'active'
        for update
      `;
      const membership = memberships[0];
      if (!membership) return true;
      if (membership.role === 'owner') {
        const owners = await sql<{ count: string }[]>`
          select count(*)::text as count from group_memberships
          where group_id = ${membership.group_id} and role = 'owner' and status = 'active'
        `;
        if (Number(owners[0]?.count ?? 0) <= 1) return false;
      }
      await sql`update group_memberships set status = 'left', ended_at = ${timestamp}, updated_at = ${timestamp} where id = ${membership.id}`;
      await sql`update groups set member_count = greatest(member_count - 1, 0), updated_at = ${timestamp} where id = ${membership.group_id}`;
      return true;
    });
  }

  async members(
    slug: string,
    limit: number,
    cursor?: string,
    filter: 'all' | 'admins' | 'moderators' | 'members' | 'banned' = 'all',
    q?: string,
  ) {
    const search = q ? `%${q.toLowerCase()}%` : null;
    return this.database.sql<GroupMemberRow[]>`
      select
        up.user_id as "userId",
        up.username,
        up.first_name as "firstName",
        up.last_name as "lastName",
        up.hide_last_name as "hideLastName",
        up.avatar_key as "avatarKey",
        gm.role,
        gm.status,
        gm.joined_at as "joinedAt"
      from group_memberships gm
      join groups g on g.id = gm.group_id
      join user_profiles up on up.user_id = gm.user_id
      where g.slug = ${slug}
        and (
          (${filter} = 'banned' and gm.status = 'banned')
          or (${filter} <> 'banned' and gm.status = 'active'
            and (
              ${filter} = 'all'
              or (${filter} = 'admins' and gm.role in ('owner', 'admin'))
              or (${filter} = 'moderators' and gm.role = 'moderator')
              or (${filter} = 'members' and gm.role = 'member')
            ))
        )
        and (
          ${search}::text is null
          or lower(up.username) like ${search}
          or lower(up.first_name) like ${search}
          or lower(up.last_name) like ${search}
        )
        and (${cursor ?? null}::text is null or up.username > ${cursor ?? null})
      order by up.username asc
      limit ${limit}
    `;
  }

  async setMemberRole(slug: string, username: string, role: GroupMembershipRole, now: Date) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const target = await sql<{ id: string; group_id: string; role: GroupMembershipRole }[]>`
        select gm.id, gm.group_id, gm.role
        from group_memberships gm
        join groups g on g.id = gm.group_id
        join user_profiles up on up.user_id = gm.user_id
        where g.slug = ${slug}
          and up.normalized_username = lower(${username})
          and gm.status = 'active'
        for update
      `;
      const membership = target[0];
      if (!membership) return false;
      if (membership.role === 'owner' && role !== 'owner') {
        const owners = await sql<{ count: string }[]>`
          select count(*)::text as count from group_memberships
          where group_id = ${membership.group_id} and role = 'owner' and status = 'active'
        `;
        if (Number(owners[0]?.count ?? 0) <= 1) return false;
      }
      const rows = await sql<{ id: string }[]>`
        update group_memberships
        set role = ${role}, updated_at = ${timestamp}
        where id = ${membership.id}
        returning id
      `;
      return rows.length > 0;
    });
  }

  async removeMember(slug: string, username: string, now: Date) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const target = await sql<{ id: string; group_id: string; role: GroupMembershipRole }[]>`
        select gm.id, gm.group_id, gm.role
        from group_memberships gm
        join groups g on g.id = gm.group_id
        join user_profiles up on up.user_id = gm.user_id
        where g.slug = ${slug}
          and up.normalized_username = lower(${username})
          and gm.status = 'active'
        for update
      `;
      const membership = target[0];
      if (!membership) return false;
      if (membership.role === 'owner') {
        const owners = await sql<{ count: string }[]>`
          select count(*)::text as count from group_memberships
          where group_id = ${membership.group_id} and role = 'owner' and status = 'active'
        `;
        if (Number(owners[0]?.count ?? 0) <= 1) return false;
      }
      await sql`
        update group_memberships
        set status = 'removed', ended_at = ${timestamp}, updated_at = ${timestamp}
        where id = ${membership.id}
      `;
      await sql`update groups set member_count = greatest(member_count - 1, 0), updated_at = ${timestamp} where id = ${membership.group_id}`;
      return true;
    });
  }

  async activeMembership(groupId: string, userId: string) {
    const rows = await this.database.sql<{ role: GroupMembershipRole }[]>`
      select role from group_memberships
      where group_id = ${groupId} and user_id = ${userId} and status = 'active'
      limit 1
    `;
    return rows[0]?.role ?? null;
  }

  async incrementPostCount(groupId: string, now: Date) {
    await this.database
      .sql`update groups set post_count = post_count + 1, updated_at = ${now.toISOString()} where id = ${groupId}`;
  }

  async listAllCategories() {
    return this.database.sql<
      { slug: string; nameKey: string; active: boolean; position: number }[]
    >`
      select slug, name_key as "nameKey", active, position
      from group_categories
      order by position asc, slug asc
    `;
  }

  async createCategory(params: { slug: string; nameKey: string; position: number; now: Date }) {
    const rows = await this.database.sql<{ slug: string }[]>`
      insert into group_categories (slug, name_key, active, position, created_at, updated_at)
      values (${params.slug}, ${params.nameKey}, true, ${params.position}, ${params.now.toISOString()}, ${params.now.toISOString()})
      on conflict (slug) do nothing
      returning slug
    `;
    return rows[0]?.slug ?? null;
  }

  async updateCategory(slug: string, values: UpdateGroupCategoryRequest, now: Date) {
    const rows = await this.database.sql<{ slug: string }[]>`
      update group_categories
      set
        name_key = coalesce(${values.nameKey ?? null}, name_key),
        active = coalesce(${values.active ?? null}, active),
        position = coalesce(${values.position ?? null}, position),
        updated_at = ${now.toISOString()}
      where slug = ${slug}
      returning slug
    `;
    return rows[0]?.slug ?? null;
  }

  async nextCategoryPosition() {
    const rows = await this.database.sql<{ next: number }[]>`
      select coalesce(max(position), 0) + 1 as next from group_categories
    `;
    return Number(rows[0]?.next ?? 1);
  }

  async findActiveBan(groupId: string, userId: string, now = new Date()) {
    const rows = await this.database.sql<{ id: string }[]>`
      select id from group_bans
      where group_id = ${groupId}
        and user_id = ${userId}
        and lifted_at is null
        and (expires_at is null or expires_at > ${now.toISOString()}::timestamptz)
      limit 1
    `;
    return rows[0] ?? null;
  }

  async banMember(params: {
    slug: string;
    username: string;
    actorUserId: string;
    reason: string | null;
    expiresAt: Date | null;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    const expiresAt = params.expiresAt?.toISOString() ?? null;
    return this.database.sql.begin(async (sql) => {
      const target = await sql<
        { id: string; group_id: string; user_id: string; role: GroupMembershipRole }[]
      >`
        select gm.id, gm.group_id, gm.user_id, gm.role
        from group_memberships gm
        join groups g on g.id = gm.group_id
        join user_profiles up on up.user_id = gm.user_id
        where g.slug = ${params.slug}
          and up.normalized_username = lower(${params.username})
          and gm.status = 'active'
        for update
      `;
      const membership = target[0];
      if (!membership) return false;
      if (membership.role === 'owner') return 'owner';
      await sql`
        update group_memberships
        set status = 'banned', ended_at = ${timestamp}, updated_at = ${timestamp}
        where id = ${membership.id}
      `;
      await sql`
        update groups
        set member_count = greatest(member_count - 1, 0), updated_at = ${timestamp}
        where id = ${membership.group_id}
      `;
      await sql`
        insert into group_bans (group_id, user_id, banned_by_user_id, reason, expires_at, created_at)
        values (
          ${membership.group_id}, ${membership.user_id}, ${params.actorUserId},
          ${params.reason}, ${expiresAt}, ${timestamp}
        )
      `;
      return { groupId: membership.group_id, userId: membership.user_id };
    });
  }

  async unbanMember(params: { slug: string; username: string; actorUserId: string; now: Date }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const ban = await sql<{ id: string; group_id: string; user_id: string }[]>`
        select b.id, b.group_id, b.user_id
        from group_bans b
        join groups g on g.id = b.group_id
        join user_profiles up on up.user_id = b.user_id
        where g.slug = ${params.slug}
          and up.normalized_username = lower(${params.username})
          and b.lifted_at is null
        for update
      `;
      const row = ban[0];
      if (!row) return false;
      await sql`
        update group_bans
        set lifted_at = ${timestamp}, lifted_by_user_id = ${params.actorUserId}
        where id = ${row.id}
      `;
      await sql`
        update group_memberships
        set status = 'removed', updated_at = ${timestamp}
        where group_id = ${row.group_id}
          and user_id = ${row.user_id}
          and status = 'banned'
      `;
      return { groupId: row.group_id };
    });
  }

  async listBans(groupId: string) {
    return this.database.sql<
      {
        username: string;
        firstName: string;
        lastName: string;
        hideLastName: boolean;
        avatarKey: string | null;
        userId: string;
        reason: string | null;
        bannedAt: Date | string;
        expiresAt: Date | string | null;
        bannedByUsername: string;
      }[]
    >`
      select
        up.username,
        up.first_name as "firstName",
        up.last_name as "lastName",
        up.hide_last_name as "hideLastName",
        up.avatar_key as "avatarKey",
        up.user_id as "userId",
        b.reason,
        b.created_at as "bannedAt",
        b.expires_at as "expiresAt",
        bup.username as "bannedByUsername"
      from group_bans b
      join user_profiles up on up.user_id = b.user_id
      join user_profiles bup on bup.user_id = b.banned_by_user_id
      where b.group_id = ${groupId} and b.lifted_at is null
        and (b.expires_at is null or b.expires_at > now())
      order by b.created_at desc
    `;
  }

  async listGroupComments(groupId: string, limit: number, cursor?: string) {
    return this.database.sql<
      {
        publicId: string;
        postPublicId: string;
        body: string | null;
        authorUsername: string;
        firstName: string;
        lastName: string;
        hideLastName: boolean;
        createdAt: Date | string;
      }[]
    >`
      select
        pc.public_id as "publicId",
        p.public_id as "postPublicId",
        pc.body,
        up.username as "authorUsername",
        up.first_name as "firstName",
        up.last_name as "lastName",
        up.hide_last_name as "hideLastName",
        pc.created_at as "createdAt"
      from post_comments pc
      join posts p on p.id = pc.post_id
      join user_profiles up on up.user_id = pc.author_user_id
      where p.group_id = ${groupId}
        and pc.status = 'published'
        and (${cursor ?? null}::uuid is null or pc.public_id < ${cursor ?? null}::uuid)
      order by pc.created_at desc, pc.public_id desc
      limit ${limit}
    `;
  }

  async hideGroupComment(groupId: string, commentPublicId: string, now: Date) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const row = await sql<{ id: string; post_id: string }[]>`
        select pc.id, pc.post_id
        from post_comments pc
        join posts p on p.id = pc.post_id
        where p.group_id = ${groupId}
          and pc.public_id = ${commentPublicId}
          and pc.status = 'published'
        for update
      `;
      if (!row[0]) return false;
      await sql`
        update post_comments
        set status = 'hidden', updated_at = ${timestamp}
        where id = ${row[0].id}
      `;
      await sql`
        update posts
        set comment_count = greatest(comment_count - 1, 0), updated_at = ${timestamp}
        where id = ${row[0].post_id}
      `;
      return true;
    });
  }

  async listGroupEvents(groupId: string, includeUnpublished: boolean) {
    return this.database.sql<
      {
        publicId: string;
        slug: string;
        title: string;
        status: string;
        startsAt: Date | string;
        endsAt: Date | string;
      }[]
    >`
      select public_id as "publicId", slug, title, status,
        starts_at as "startsAt", ends_at as "endsAt"
      from events
      where organizer_group_id = ${groupId}
        and (${includeUnpublished} or status in ('published', 'completed', 'cancelled'))
      order by starts_at desc, public_id desc
      limit 50
    `;
  }

  async listGroupReports(groupId: string, groupPublicId: string) {
    return this.database.sql<
      {
        publicId: string;
        targetType: string;
        targetPublicId: string;
        reasonCode: string;
        status: string;
        createdAt: Date | string;
      }[]
    >`
      select mr.public_id as "publicId", mr.target_type::text as "targetType",
        mr.target_public_id::text as "targetPublicId", mr.reason_code::text as "reasonCode",
        mr.status::text as "status", mr.created_at as "createdAt"
      from moderation_reports mr
      where mr.status in ('open', 'reviewing')
        and (
          (mr.target_type = 'group' and mr.target_public_id = ${groupPublicId})
          or (
            mr.target_type = 'post' and exists (
              select 1 from posts p
              where p.public_id = mr.target_public_id and p.group_id = ${groupId}
            )
          )
          or (
            mr.target_type = 'comment' and exists (
              select 1 from post_comments pc
              join posts p on p.id = pc.post_id
              where pc.public_id = mr.target_public_id and p.group_id = ${groupId}
            )
          )
        )
      order by mr.created_at desc
      limit 40
    `;
  }

  async listModerationActions(groupId: string, limit = 40) {
    return this.database.sql<
      {
        action: string;
        actorUsername: string;
        targetType: string;
        targetRef: string | null;
        reason: string | null;
        createdAt: Date | string;
      }[]
    >`
      select a.action, up.username as "actorUsername", a.target_type as "targetType",
        a.target_ref as "targetRef", a.reason, a.created_at as "createdAt"
      from group_moderation_actions a
      join user_profiles up on up.user_id = a.actor_user_id
      where a.group_id = ${groupId}
      order by a.created_at desc
      limit ${limit}
    `;
  }

  async recordModerationAction(params: {
    groupId: string;
    actorUserId: string;
    action: string;
    targetType: string;
    targetRef?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown> | null;
  }) {
    await this.database.sql`
      insert into group_moderation_actions (
        group_id, actor_user_id, action, target_type, target_ref, reason, metadata
      )
      values (
        ${params.groupId}, ${params.actorUserId}, ${params.action}, ${params.targetType},
        ${params.targetRef ?? null}, ${params.reason ?? null},
        ${params.metadata ? JSON.stringify(params.metadata) : null}::jsonb
      )
    `;
  }

  async updateAppearance(
    slug: string,
    values: { avatarKey?: string | null; coverKey?: string | null },
    now: Date,
  ) {
    const timestamp = now.toISOString();
    if (values.avatarKey !== undefined) {
      await this.database.sql`
        update groups
        set avatar_key = ${values.avatarKey}, updated_at = ${timestamp}
        where slug = ${slug}
      `;
    }
    if (values.coverKey !== undefined) {
      await this.database.sql`
        update groups
        set cover_key = ${values.coverKey}, updated_at = ${timestamp}
        where slug = ${slug}
      `;
    }
  }

  async appearanceKeys(slug: string) {
    const rows = await this.database.sql<{ avatar_key: string | null; cover_key: string | null }[]>`
      select avatar_key, cover_key from groups where slug = ${slug} limit 1
    `;
    return rows[0] ?? null;
  }

  private baseSelect(viewerUserId: string) {
    return this.database.sql`
      select
        g.id,
        g.public_id as "publicId",
        g.slug,
        g.name,
        g.description,
        coalesce(ic.slug, gc.slug) as "categorySlug",
        coalesce(ic.name, gc.name_key) as "categoryNameKey",
        ic.public_id as "interestCategoryPublicId",
        g.interest_review_required as "interestReviewRequired",
        coalesce((select jsonb_agg(jsonb_build_object('publicId', i.public_id, 'slug', i.slug, 'name', i.name, 'adminAssigned', gil.admin_assigned) order by i.position, i.name)
          from group_interest_links gil join interests i on i.id = gil.interest_id where gil.group_id = g.id), '[]'::jsonb) as interests,
        g.creator_user_id as "creatorUserId",
        g.province_id as "provinceId",
        g.district_id as "districtId",
        g.scope,
        g.status,
        g.member_count as "memberCount",
        g.post_count as "postCount",
        g.avatar_key as "avatarKey",
        g.cover_key as "coverKey",
        g.rejection_reason as "rejectionReason",
        g.submitted_at as "submittedAt",
        g.approved_at as "approvedAt",
        g.created_at as "createdAt",
        gm.role as "viewerRole",
        gm.status as "viewerStatus"
      from groups g
      join group_categories gc on gc.id = g.category_id
      left join interest_categories ic on ic.id = g.interest_category_id
      left join lateral (
        select role, status
        from group_memberships
        where group_id = g.id
          and user_id = ${viewerUserId}
          and status in ('active', 'banned')
        order by case when status = 'active' then 0 else 1 end, created_at desc
        limit 1
      ) gm on true
    `;
  }
}
