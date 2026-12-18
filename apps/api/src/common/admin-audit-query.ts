import { HttpException } from '@nestjs/common';
import type { auditLogQuerySchema } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import type { z } from 'zod';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { safeAuditMetadata } from './admin-audit-safety.js';

type AuditQuery = z.infer<typeof auditLogQuerySchema>;
type AuditRow = {
  public_id: string;
  actor_user_id: string | null;
  actor_role: string | null;
  actor_username: string | null;
  actor_display_name: string | null;
  action: string;
  target_type: string;
  target_public_id: string | null;
  metadata: unknown;
  created_at: Date | string;
  province_name: string | null;
  district_name: string | null;
  source: 'audit' | 'finance' | 'request';
  cursor_time: string;
};

export async function listAdminAudit(
  database: DatabaseClient,
  scope: ViewerScope,
  input: AuditQuery,
) {
  if (!['super_admin', 'province_admin', 'district_admin'].includes(scope.platformRole))
    throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
  if (input.regionalOnly && scope.platformRole !== 'super_admin')
    throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
  if (input.from && input.to && new Date(input.from) > new Date(input.to))
    throw new HttpException({ code: 'AUDIT_DATE_RANGE_INVALID' }, 400);
  let cursor: { time: string; id: string; source: string } | null = null;
  if (input.cursor) {
    try {
      const value: unknown = JSON.parse(Buffer.from(input.cursor, 'base64url').toString('utf8'));
      if (
        !value ||
        typeof value !== 'object' ||
        !('time' in value) ||
        !('id' in value) ||
        !('source' in value) ||
        typeof value.time !== 'string' ||
        typeof value.id !== 'string' ||
        typeof value.source !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T.*Z$/.test(value.time) ||
        Number.isNaN(Date.parse(value.time)) ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value.id) ||
        !['audit', 'finance', 'request'].includes(value.source)
      )
        throw new Error('invalid');
      cursor = { time: value.time, id: value.id, source: value.source };
    } catch {
      throw new HttpException({ code: 'AUDIT_CURSOR_INVALID' }, 400);
    }
  }
  const rows = await database.sql<AuditRow[]>`
    with combined as (
      select ae.public_id::text, ae.actor_user_id, ae.actor_role, up.username as actor_username,
        trim(concat_ws(' ', up.first_name, up.last_name)) as actor_display_name,
        ae.action, ae.target_type, ae.target_public_id, ae.metadata, ae.created_at, ae.province_id, ae.district_id, 'audit'::text as source
      from admin_audit_events ae left join user_profiles up on up.user_id = ae.actor_user_id
      where ${scope.platformRole === 'super_admin'} or (ae.province_id = ${scope.adminProvinceId} and (${scope.platformRole === 'province_admin'} or ae.district_id is null or ae.district_id = ${scope.adminDistrictId}))
      union all
      select fa.id::text, fa.actor_user_id, null::varchar as actor_role, up.username,
        trim(concat_ws(' ', up.first_name, up.last_name)), fa.action, 'finance', fa.target_public_id, fa.metadata, fa.created_at,
        null::uuid, null::uuid, 'finance'
      from finance_admin_audit_events fa left join user_profiles up on up.user_id = fa.actor_user_id where ${scope.platformRole === 'super_admin'}
      union all
      select ra.public_id::text, ra.actor_user_id, ra.actor_role, ra.actor_username, ra.actor_display_name,
        ra.action, ra.target_type, ra.target_public_id, ra.metadata, ra.created_at, ra.province_id, ra.district_id, 'request'
      from admin_request_audit_events ra
      where (${scope.platformRole === 'super_admin'} or (ra.province_id = ${scope.adminProvinceId} and (${scope.platformRole === 'province_admin'} or ra.district_id is null or ra.district_id = ${scope.adminDistrictId})))
        and (ra.phase = 'completed' or not exists(select 1 from admin_request_audit_events completed where completed.request_id = ra.request_id and completed.phase = 'completed'))
    ), filtered as (
      select combined.*, p.name as province_name, d.name as district_name from combined
      left join provinces p on p.id = combined.province_id left join districts d on d.id = combined.district_id
      where (${input.actorUserId ?? null}::uuid is null or combined.actor_user_id = ${input.actorUserId ?? null}::uuid)
        and (${input.actorRole ?? null}::text is null or combined.actor_role = ${input.actorRole ?? null})
        and (${input.regionalOnly ?? false} = false or combined.actor_role in ('province_admin', 'district_admin')
          or (${input.actorUserId ?? null}::uuid is not null and combined.actor_role is null and combined.source = 'audit'))
        and (${input.provinceId ?? null}::uuid is null or combined.province_id = ${input.provinceId ?? null}::uuid)
        and (${input.districtId ?? null}::uuid is null or combined.district_id = ${input.districtId ?? null}::uuid)
        and (${input.action ?? null}::text is null or combined.action = ${input.action ?? null})
        and (${input.targetType ?? null}::text is null or combined.target_type = ${input.targetType ?? null})
        and (${input.targetPublicId ?? null}::text is null or combined.target_public_id = ${input.targetPublicId ?? null})
        and (${input.source ?? null}::text is null or combined.source = ${input.source ?? null})
        and (${input.outcome ?? null}::text is null or combined.metadata->>'outcome' = ${input.outcome ?? null})
        and (${input.includeReads ?? false} or (coalesce(combined.metadata->>'method', '') <> 'GET'
          and combined.action <> 'POST /api/v1/admin/security-events/search'))
        and (${input.from ?? null}::timestamptz is null or combined.created_at >= ${input.from ?? null}::timestamptz)
        and (${input.to ?? null}::timestamptz is null or combined.created_at <= ${input.to ?? null}::timestamptz)
        and (${input.q ?? ''} = '' or concat_ws(' ', combined.actor_username, combined.actor_display_name, combined.action, combined.target_public_id, combined.metadata->>'reason') ilike ${`%${input.q ?? ''}%`})
    )
    select *, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time
    from filtered where (${cursor?.time ?? null}::timestamptz is null or (created_at, public_id, source) < (${cursor?.time ?? null}::timestamptz, ${cursor?.id ?? null}, ${cursor?.source ?? null}))
    order by created_at desc, public_id desc, source desc limit ${input.limit + 1}
  `;
  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  const outcomes = page.map((row) => safeAuditMetadata(row.metadata).outcome);
  return {
    events: page.map((row) => ({
      publicId: row.public_id,
      actorUserId: row.actor_user_id,
      actorUsername: row.actor_username,
      actorDisplayName: row.actor_display_name || null,
      actorRole: row.actor_role,
      provinceName: row.province_name,
      districtName: row.district_name,
      source: row.source,
      action: row.action,
      targetType: row.target_type,
      targetPublicId: row.target_public_id,
      metadata: safeAuditMetadata(row.metadata),
      createdAt: new Date(row.created_at).toISOString(),
    })),
    nextCursor:
      rows.length > input.limit && last
        ? Buffer.from(
            JSON.stringify({ time: last.cursor_time, id: last.public_id, source: last.source }),
          ).toString('base64url')
        : null,
    summary: {
      total: page.length,
      success: outcomes.filter((outcome) => outcome === 'success').length,
      denied: outcomes.filter((outcome) => outcome === 'denied').length,
      error: outcomes.filter((outcome) => outcome === 'error').length,
      started: outcomes.filter((outcome) => outcome === 'started').length,
    },
  };
}
