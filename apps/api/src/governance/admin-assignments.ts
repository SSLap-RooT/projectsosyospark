import { HttpException } from '@nestjs/common';
import type {
  communityAssignmentsQuerySchema,
  revokeCommunityAssignmentSchema,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import type { z } from 'zod';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { auditScopeColumns } from '../common/audit-scope.js';

export async function listAdminAssignments(
  database: DatabaseClient,
  scope: ViewerScope,
  query: z.infer<typeof communityAssignmentsQuerySchema>,
) {
  if (
    scope.platformRole === 'standard_user' ||
    (scope.platformRole !== 'super_admin' && query.role !== 'group_representative')
  )
    throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
  let cursor: { id: string; source: string } | null = null;
  if (query.cursor) {
    try {
      cursor = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')) as {
        id: string;
        source: string;
      };
      if (
        !cursor ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(cursor.id) ||
        !['community', 'platform'].includes(cursor.source)
      )
        throw new Error('invalid');
    } catch {
      throw new HttpException({ code: 'ASSIGNMENT_CURSOR_INVALID' }, 400);
    }
  }
  const rows = await database.sql<
    {
      public_id: string;
      user_id: string;
      role: 'group_representative' | 'province_representative' | 'district_representative';
      group_public_id: string | null;
      group_slug: string | null;
      group_name: string | null;
      province_id: string | null;
      province_name: string | null;
      province_slug: string | null;
      district_id: string | null;
      district_name: string | null;
      district_slug: string | null;
      source: 'community' | 'platform';
      active: boolean;
      revoked_at: Date | string | null;
      created_at: Date | string;
      group_role_managed: boolean | null;
      username: string;
      display_name: string;
      account_status: string;
    }[]
  >`
    with assignments as (
      select cra.public_id, cra.user_id, cra.role::text, g.public_id as group_public_id, g.slug as group_slug,
        g.name as group_name, coalesce(cra.province_id, g.province_id) as province_id,
        coalesce(cra.district_id, g.district_id) as district_id, 'community' as source,
        cra.active, cra.revoked_at, cra.created_at, cra.group_role_managed
      from community_role_assignments cra left join groups g on g.id = cra.group_id
      union all
      select pra.id, pra.user_id, case pra.role when 'province_admin' then 'province_representative' else 'district_representative' end,
        null::uuid, null::varchar, null::varchar, pra.province_id, pra.district_id, 'platform',
        pra.active, pra.revoked_at, pra.created_at, null::boolean
      from platform_role_assignments pra where pra.role in ('province_admin', 'district_admin')
        and not exists(select 1 from community_role_assignments cra where cra.user_id = pra.user_id
          and cra.role::text = case pra.role when 'province_admin' then 'province_representative' else 'district_representative' end
          and cra.province_id = pra.province_id and cra.district_id is not distinct from pra.district_id and cra.active = pra.active)
    )
    select a.*, p.name as province_name, p.slug as province_slug, d.name as district_name, d.slug as district_slug,
      up.username, trim(concat_ws(' ', up.first_name, up.last_name)) as display_name, u.status::text as account_status
    from assignments a join users u on u.id = a.user_id join user_profiles up on up.user_id = a.user_id
    left join provinces p on p.id = a.province_id left join districts d on d.id = a.district_id
    where (${scope.platformRole === 'super_admin'} or (a.role = 'group_representative' and a.province_id = ${scope.adminProvinceId} and (${scope.platformRole === 'province_admin'} or a.district_id = ${scope.adminDistrictId})))
      and (${query.role ?? null}::text is null or a.role = ${query.role ?? null})
      and (${query.includeRevoked} or (a.active and a.revoked_at is null))
      and (${query.q ?? ''} = '' or concat_ws(' ', up.username, up.first_name, up.last_name, a.group_name, p.name, d.name) ilike ${`%${query.q ?? ''}%`})
      and (${cursor?.id ?? null}::uuid is null or (a.public_id::text, a.source) < (${cursor?.id ?? null}, ${cursor?.source ?? null}))
    order by a.public_id::text desc, a.source desc limit ${query.limit + 1}
  `;
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    assignments: page.map((row) => ({
      publicId: row.public_id,
      role: row.role,
      source: row.source,
      active: row.active,
      revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
      groupRoleManaged: row.group_role_managed,
      user: {
        userId: row.user_id,
        username: row.username,
        displayName: row.display_name,
        accountStatus: row.account_status,
      },
      group:
        row.group_public_id && row.group_slug
          ? { publicId: row.group_public_id, slug: row.group_slug, name: row.group_name ?? '' }
          : null,
      province: row.province_id
        ? { id: row.province_id, name: row.province_name ?? '', slug: row.province_slug ?? '' }
        : null,
      district: row.district_id
        ? { id: row.district_id, name: row.district_name ?? '', slug: row.district_slug ?? '' }
        : null,
      createdAt: new Date(row.created_at).toISOString(),
    })),
    nextCursor:
      rows.length > query.limit && last
        ? Buffer.from(JSON.stringify({ id: last.public_id, source: last.source })).toString(
            'base64url',
          )
        : null,
  };
}

export async function revokeAdminAssignment(
  database: DatabaseClient,
  scope: ViewerScope,
  publicId: string,
  input: z.infer<typeof revokeCommunityAssignmentSchema>,
) {
  if (scope.platformRole === 'standard_user')
    throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
  return database.sql.begin(async (sql) => {
    const actor = await sql`
      select id from platform_role_assignments where user_id = ${scope.userId} and role::text = ${scope.platformRole}
        and active and revoked_at is null and province_id is not distinct from ${scope.adminProvinceId}::uuid
        and district_id is not distinct from ${scope.adminDistrictId}::uuid for share
    `;
    if (!actor.length) throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
    if (input.source === 'platform') {
      if (scope.platformRole !== 'super_admin')
        throw new HttpException({ code: 'SUPER_ADMIN_ONLY' }, 403);
      const [assignment] = await sql<
        {
          id: string;
          user_id: string;
          role: string;
          province_id: string;
          district_id: string | null;
        }[]
      >`
        select id, user_id, role, province_id, district_id from platform_role_assignments
        where id = ${publicId} and role in ('province_admin', 'district_admin') and active and revoked_at is null for update
      `;
      if (!assignment) throw new HttpException({ code: 'ASSIGNMENT_NOT_FOUND' }, 404);
      if (assignment.user_id === scope.userId)
        throw new HttpException({ code: 'COMMUNITY_SELF_ASSIGN_FORBIDDEN' }, 403);
      await sql`update platform_role_assignments set active = false, revoked_at = now() where id = ${assignment.id}`;
      await sql`update community_role_assignments set active = false, revoked_at = now()
        where user_id = ${assignment.user_id} and role::text = ${assignment.role === 'province_admin' ? 'province_representative' : 'district_representative'}
          and province_id = ${assignment.province_id} and district_id is not distinct from ${assignment.district_id}::uuid and active and revoked_at is null`;
      await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, 'community.revoke', 'community_assignment', ${publicId}, ${JSON.stringify({ reason: input.reason, targetUserId: assignment.user_id, role: assignment.role, before: { active: true }, after: { active: false }, source: 'platform' })}::jsonb, ${auditScopeColumns(sql, scope.userId)})`;
      return { ok: true as const };
    }
    const [assignment] = await sql<
      {
        id: string;
        user_id: string;
        role: string;
        group_id: string | null;
        province_id: string | null;
        district_id: string | null;
        group_role_managed: boolean | null;
        previous_group_role: string | null;
        group_province_id: string | null;
        group_district_id: string | null;
      }[]
    >`
      select cra.*, g.province_id as group_province_id, g.district_id as group_district_id
      from community_role_assignments cra left join groups g on g.id = cra.group_id
      where cra.public_id = ${publicId} and cra.active and cra.revoked_at is null for update of cra
    `;
    if (!assignment) throw new HttpException({ code: 'ASSIGNMENT_NOT_FOUND' }, 404);
    if (assignment.user_id === scope.userId)
      throw new HttpException({ code: 'COMMUNITY_SELF_ASSIGN_FORBIDDEN' }, 403);
    if (
      scope.platformRole !== 'super_admin' &&
      (assignment.role !== 'group_representative' ||
        assignment.group_province_id !== scope.adminProvinceId ||
        (scope.platformRole === 'district_admin' &&
          assignment.group_district_id !== scope.adminDistrictId))
    )
      throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
    await sql`update community_role_assignments set active = false, revoked_at = now() where id = ${assignment.id}`;
    if (assignment.role !== 'group_representative') {
      const role =
        assignment.role === 'province_representative' ? 'province_admin' : 'district_admin';
      await sql`update platform_role_assignments set active = false, revoked_at = now()
        where user_id = ${assignment.user_id} and role::text = ${role} and province_id = ${assignment.province_id}
          and district_id is not distinct from ${assignment.district_id}::uuid and active and revoked_at is null`;
    } else if (
      assignment.group_id &&
      (assignment.group_role_managed === true ||
        (assignment.group_role_managed === null && input.removeGroupManagement))
    ) {
      await sql`update group_memberships set role = ${assignment.previous_group_role ?? 'member'}::group_membership_role, updated_at = now()
        where group_id = ${assignment.group_id} and user_id = ${assignment.user_id} and status = 'active' and role = 'admin'`;
    }
    await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
      values (${scope.userId}, 'community.revoke', 'community_assignment', ${publicId}, ${JSON.stringify({ reason: input.reason, targetUserId: assignment.user_id, role: assignment.role, before: { active: true }, after: { active: false }, source: 'community' })}::jsonb, ${auditScopeColumns(sql, scope.userId)})`;
    return { ok: true as const };
  });
}
