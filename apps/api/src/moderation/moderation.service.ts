import {
  moderationActionsByTarget,
  type auditLogQuerySchema,
  resolveModerationReportSchema,
  type ModerationAction,
  type moderationTargetTypeSchema,
} from '@sosyospark/contracts';
import type { z } from 'zod';
import { RealtimeService } from '../realtime/realtime.service.js';
import { createSystemMessageInTransaction } from '../system-messages/system-messages.service.js';
import { HttpException, HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import type {
  CreateEventDmReport,
  CreateModerationAppeal,
  CreateModerationReport,
  CreateModerationSanction,
  ModerationRestrictionScope,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import { DATABASE_CLIENT } from '../tokens.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { listAdminAudit } from '../common/admin-audit-query.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

const REASONS = [
  'spam',
  'harassment',
  'hate_speech',
  'violence',
  'sexual_content',
  'fraud',
  'privacy',
  'illegal',
  'other',
] as const;

@Injectable()
export class ModerationService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  reasons() {
    return { reasons: REASONS.map((code) => ({ code, labelKey: `moderation.reason.${code}` })) };
  }

  async dashboard(scope: ViewerScope) {
    this.assertAdmin(scope);
    await this.expireSanctions();
    const [summary] = await this.database.sql<
      {
        earliest_event: Date | string | null;
        age_groups: number | null;
        age_events: number | null;
        age_organizations: number | null;
        age_appeals: number | null;
        age_reports: number | null;
        total_users: number;
        active_users: number;
        pending_organizations: number;
        pending_businesses: number;
        pending_institutions: number;
        pending_groups: number;
        pending_events: number;
        pending_ads: number;
        pending_campaigns: number;
        pending_community_applications: number;
        pending_appeals: number;
        open_auctions: number;
        pending_eft: number;
        open_reports: number;
        active_sanctions: number;
        group_interest_review: number;
        province_assignments: number;
        district_assignments: number;
        group_representatives: number;
        recent_management_requests: number;
        recent_failed_requests: number;
      }[]
    >`
      select
        (select floor(extract(epoch from now()-min(g.submitted_at))/3600)::int from groups g where g.status = 'pending_approval' and ${this.scopeWhere(scope, 'g')}) as age_groups,
        (select floor(extract(epoch from now()-min(e.submitted_at))/3600)::int from events e where e.status = 'pending_approval' and ${this.scopeWhere(scope, 'e')}) as age_events,
        (select min(e.starts_at) from events e where e.status = 'pending_approval' and ${this.scopeWhere(scope, 'e')}) as earliest_event,
        (select floor(extract(epoch from now()-min(op.submitted_at))/3600)::int from organization_profiles op where op.status = 'pending_approval' and ${this.scopeWhere(scope, 'op')}) as age_organizations,
        (select floor(extract(epoch from now()-min(ma.created_at))/3600)::int from moderation_appeals ma join moderation_sanctions ms on ms.id = ma.sanction_id where ma.status = 'pending' and ${this.sanctionScopeWhere(scope, 'ms')}) as age_appeals,
        (select floor(extract(epoch from now()-min(mr.created_at))/3600)::int from moderation_reports mr where mr.status in ('open', 'reviewing') and ${this.reportScopeWhere(scope, 'mr')}) as age_reports,
        (select count(*)::int from users u left join user_locations ul on ul.user_id = u.id and ul.is_active = true where ${this.scopeWhere(scope, 'ul')}) as total_users,
        (select count(*)::int from users u left join user_locations ul on ul.user_id = u.id and ul.is_active = true where u.status = 'active' and ${this.scopeWhere(scope, 'ul')}) as active_users,
        (select count(*)::int from organization_profiles op where op.status = 'pending_approval' and ${this.scopeWhere(scope, 'op')}) as pending_organizations,
        (select count(*)::int from organization_profiles op inner join organizations org on org.id = op.organization_id where op.status = 'pending_approval' and org.type = 'business' and ${this.scopeWhere(scope, 'op')}) as pending_businesses,
        (select count(*)::int from organization_profiles op inner join organizations org on org.id = op.organization_id where op.status = 'pending_approval' and org.type = 'institution' and ${this.scopeWhere(scope, 'op')}) as pending_institutions,
        (select count(*)::int from groups g where g.status = 'pending_approval' and ${this.scopeWhere(scope, 'g')}) as pending_groups,
        (select count(*)::int from events e where e.status = 'pending_approval' and ${this.scopeWhere(scope, 'e')}) as pending_events,
        (select count(*)::int from ad_campaigns ac where ac.status = 'pending_approval' and ${this.scopeWhere(scope, 'ac')}) as pending_ads,
        (select count(*)::int from promo_campaigns pc where pc.status = 'pending_approval' and ${this.scopeWhere(scope, 'pc')}) as pending_campaigns,
        (select count(*)::int from community_role_applications cra where cra.status = 'pending' and ${this.communityApplicationScopeWhere(scope)}) as pending_community_applications,
        (select count(*)::int from moderation_appeals ma join moderation_sanctions ms on ms.id = ma.sanction_id where ma.status = 'pending' and ${this.sanctionScopeWhere(scope, 'ms')}) as pending_appeals,
        (select count(*)::int from event_auctions ea where ea.status = 'open' and ${this.scopeWhere(scope, 'ea')}) as open_auctions,
        (select count(*)::int from bank_transfer_requests where status = 'pending') as pending_eft,
        (select count(*)::int from moderation_reports mr where mr.status in ('open', 'reviewing') and ${this.reportScopeWhere(scope, 'mr')}) as open_reports,
        (select count(*)::int from moderation_sanctions ms where ms.status = 'active' and ms.starts_at <= now() and (ms.expires_at is null or ms.expires_at > now()) and ${this.sanctionScopeWhere(scope, 'ms')}) as active_sanctions,
        (select count(*)::int from groups g where g.interest_review_required and g.status not in ('archived', 'suspended') and ${this.scopeWhere(scope, 'g')}) as group_interest_review,
        (select count(*)::int from platform_role_assignments where ${scope.platformRole === 'super_admin'} and role = 'province_admin' and active and revoked_at is null) as province_assignments,
        (select count(*)::int from platform_role_assignments where ${scope.platformRole === 'super_admin'} and role = 'district_admin' and active and revoked_at is null) as district_assignments,
        (select count(*)::int from community_role_assignments where ${scope.platformRole === 'super_admin'} and role = 'group_representative' and active and revoked_at is null) as group_representatives,
        (select count(*)::int from admin_request_audit_events activity where activity.phase = 'completed' and activity.created_at >= now() - interval '24 hours' and coalesce(activity.metadata->>'method', '') <> 'GET'
          and (${scope.platformRole === 'super_admin'} or (activity.province_id = ${scope.adminProvinceId} and (${scope.platformRole === 'province_admin'} or activity.district_id = ${scope.adminDistrictId})))) as recent_management_requests,
        (select count(*)::int from admin_request_audit_events activity where activity.phase = 'completed' and activity.created_at >= now() - interval '24 hours' and activity.metadata->>'outcome' in ('denied', 'error')
          and (${scope.platformRole === 'super_admin'} or (activity.province_id = ${scope.adminProvinceId} and (${scope.platformRole === 'province_admin'} or activity.district_id = ${scope.adminDistrictId})))) as recent_failed_requests
    `;
    const recentAudit = await this.auditEvents(scope, { limit: 8 });
    return {
      queue: {
        area:
          scope.platformRole === 'super_admin'
            ? 'Tüm bölgeler'
            : scope.platformRole === 'province_admin'
              ? 'Yetkili il'
              : 'Yetkili ilçe',
        eventAt: summary?.earliest_event ? new Date(summary.earliest_event).toISOString() : null,
        hours: {
          groups: summary?.age_groups ?? null,
          events: summary?.age_events ?? null,
          organizations: summary?.age_organizations ?? null,
          appeals: summary?.age_appeals ?? null,
          reports: summary?.age_reports ?? null,
        },
      },
      management: {
        groupsNeedingInterestReview: summary?.group_interest_review ?? 0,
        activeProvinceAssignments: summary?.province_assignments ?? 0,
        activeDistrictAssignments: summary?.district_assignments ?? 0,
        activeGroupRepresentatives: summary?.group_representatives ?? 0,
        recentManagementRequests: summary?.recent_management_requests ?? 0,
        recentFailedRequests: summary?.recent_failed_requests ?? 0,
      },
      summary: {
        totalUsers: summary?.total_users ?? 0,
        activeUsers: summary?.active_users ?? 0,
        pendingOrganizations: summary?.pending_organizations ?? 0,
        pendingBusinesses: summary?.pending_businesses ?? 0,
        pendingInstitutions: summary?.pending_institutions ?? 0,
        pendingGroups: summary?.pending_groups ?? 0,
        pendingEvents: summary?.pending_events ?? 0,
        pendingAds: summary?.pending_ads ?? 0,
        pendingCampaigns: summary?.pending_campaigns ?? 0,
        pendingCommunityApplications: summary?.pending_community_applications ?? 0,
        pendingAppeals: summary?.pending_appeals ?? 0,
        openAuctions: summary?.open_auctions ?? 0,
        pendingEft: scope.platformRole === 'super_admin' ? (summary?.pending_eft ?? 0) : 0,
        openReports: summary?.open_reports ?? 0,
        activeSanctions: summary?.active_sanctions ?? 0,
      },
      recentAudit: recentAudit.events,
    };
  }

  async adminUsers(
    scope: ViewerScope,
    input: {
      q?: string | undefined;
      status?: string | undefined;
      cursor?: string | undefined;
      limit: number;
    },
  ) {
    this.assertAdmin(scope);
    await this.expireSanctions();
    const q = input.q ? `%${input.q.toLowerCase()}%` : null;
    const rows = await this.database.sql<UserRow[]>`
      select u.id, u.id as public_id, u.status, u.created_at, up.first_name, up.last_name,
        up.username, ul.province_id, ul.district_id,
        ups.expires_at as premium_expires_at,
        coalesce(rs.open_reports, 0)::int as open_reports,
        coalesce(rs.total_reports, 0)::int as total_reports
      from users u
      join user_profiles up on up.user_id = u.id
      left join user_locations ul on ul.user_id = u.id and ul.is_active = true
      left join user_premium_subscriptions ups on ups.user_id = u.id and ups.status = 'active' and ups.expires_at > now()
      left join (
        select target_user_id,
          count(*) filter (where status in ('open', 'reviewing')) as open_reports,
          count(*) as total_reports
        from moderation_reports
        where target_user_id is not null
        group by target_user_id
      ) rs on rs.target_user_id = u.id
      where ${this.scopeWhere(scope, 'ul')}
        and (${input.status ?? null}::text is null or u.status = ${input.status ?? null})
        and (${q}::text is null or lower(up.username) like ${q} or lower(up.first_name || ' ' || up.last_name) like ${q} or lower(u.email) like ${q})
        and (${input.cursor ?? null}::uuid is null or u.id > ${input.cursor ?? null})
      order by u.id asc
      limit ${input.limit + 1}
    `;
    const page = rows.slice(0, input.limit);
    const sanctions = await this.activeSanctionsForUsers(page.map((row) => row.id));
    return {
      users: page.map((row) => toAdminUser(row, sanctions.get(row.id) ?? [])),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async adminUser(scope: ViewerScope, publicId: string) {
    this.assertAdmin(scope);
    await this.expireSanctions(publicId);
    const rows = await this.database.sql<UserRow[]>`
      select u.id, u.id as public_id, u.status, u.created_at, up.first_name, up.last_name,
        up.username, ul.province_id, ul.district_id,
        ups.expires_at as premium_expires_at,
        coalesce(rs.open_reports, 0)::int as open_reports,
        coalesce(rs.total_reports, 0)::int as total_reports
      from users u
      join user_profiles up on up.user_id = u.id
      left join user_locations ul on ul.user_id = u.id and ul.is_active = true
      left join user_premium_subscriptions ups on ups.user_id = u.id and ups.status = 'active' and ups.expires_at > now()
      left join (
        select target_user_id,
          count(*) filter (where status in ('open', 'reviewing')) as open_reports,
          count(*) as total_reports
        from moderation_reports
        where target_user_id is not null
        group by target_user_id
      ) rs on rs.target_user_id = u.id
      where u.id = ${publicId} and ${this.scopeWhere(scope, 'ul')}
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('ADMIN_USER_NOT_FOUND');
    const sanctions = await this.activeSanctionsForUsers([row.id]);
    return { user: toAdminUser(row, sanctions.get(row.id) ?? []) };
  }

  async createReport(
    scope: ViewerScope,
    input: CreateModerationReport,
    resolvedTarget?: ResolvedTarget,
  ) {
    const target =
      resolvedTarget ?? (await this.resolveTarget(scope, input.targetType, input.targetPublicId));
    if (!target) throw notFound('REPORT_TARGET_NOT_FOUND');
    try {
      const [row] = await this.database.sql<ReportRow[]>`
        insert into moderation_reports (
          reporter_user_id, target_type, target_public_id, target_user_id,
          target_province_id, target_district_id, target_geo_scope, target_summary,
          reason_code, description, evidence_json
        )
        values (
          ${scope.userId}, ${input.targetType}, ${input.targetPublicId}, ${target.targetUserId},
          ${target.provinceId}, ${target.districtId}, ${target.geoScope},
          ${target.summary}, ${input.reasonCode}, ${input.description ?? null},
          ${target.evidence ? JSON.stringify(target.evidence) : null}::jsonb
        )
        returning ${this.database.sql.unsafe(reportSelectSql(null))}
      `;
      if (!row) throw new Error('Report was not created');
      await this.database.sql`
        insert into moderation_report_history (report_id, actor_user_id, to_status, action, note)
        values (${row.id}, ${scope.userId}, ${row.status}, 'create', ${input.reasonCode})
      `;
      return { report: toReport(row, false) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw moderationError('REPORT_DUPLICATE_OPEN', HttpStatus.CONFLICT, 'Report already open');
      }
      throw error;
    }
  }

  async createEventConversationPeerReport(
    scope: ViewerScope,
    conversationPublicId: string,
    input: CreateEventDmReport,
  ) {
    const target = await this.resolveEventConversationPeer(scope, conversationPublicId);
    if (!target?.targetUserId) throw notFound('REPORT_TARGET_NOT_FOUND');
    return this.createReport(
      scope,
      {
        targetType: 'user',
        targetPublicId: target.targetUserId,
        reasonCode: input.reasonCode,
        description: input.description ?? null,
      },
      target,
    );
  }

  async createEventConversationMessageReport(
    scope: ViewerScope,
    conversationPublicId: string,
    messagePublicId: string,
    input: CreateEventDmReport,
  ) {
    const target = await this.resolveEventConversationMessage(
      scope,
      conversationPublicId,
      messagePublicId,
    );
    if (!target) throw notFound('REPORT_TARGET_NOT_FOUND');
    return this.createReport(
      scope,
      {
        targetType: 'dm_message',
        targetPublicId: messagePublicId,
        reasonCode: input.reasonCode,
        description: input.description ?? null,
      },
      target,
    );
  }

  async mine(userId: string, limit: number, cursor?: string) {
    const rows = await this.database.sql<ReportRow[]>`
      select ${this.database.sql.unsafe(reportSelectSql('mr'))}
      from moderation_reports mr
      where mr.reporter_user_id = ${userId}
        and (${cursor ?? null}::uuid is null or mr.public_id < ${cursor ?? null})
      order by mr.created_at desc, mr.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      reports: page.map((row) => toReport(row, false)),
      nextCursor: rows.length > limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async reports(scope: ViewerScope, limit: number, cursor?: string, status?: string) {
    this.assertAdmin(scope);
    const rows = await this.database.sql<ReportRow[]>`
      select ${this.database.sql.unsafe(reportSelectSql('mr'))},
        rup.username as reporter_username,
        aup.username as assigned_username
      from moderation_reports mr
      left join user_profiles rup on rup.user_id = mr.reporter_user_id
      left join user_profiles aup on aup.user_id = mr.assigned_admin_user_id
      where ${this.reportScopeWhere(scope, 'mr')}
        and (${status ?? null}::text is null or mr.status = ${status ?? null})
        and (${cursor ?? null}::uuid is null or mr.public_id < ${cursor ?? null})
      order by mr.created_at desc, mr.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      reports: page.map((row) => toReport(row, true)),
      nextCursor: rows.length > limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async report(scope: ViewerScope, publicId: string) {
    this.assertAdmin(scope);
    const [row] = await this.database.sql<ReportRow[]>`
      select ${this.database.sql.unsafe(reportSelectSql('mr'))},
        rup.username as reporter_username,
        aup.username as assigned_username
      from moderation_reports mr
      left join user_profiles rup on rup.user_id = mr.reporter_user_id
      left join user_profiles aup on aup.user_id = mr.assigned_admin_user_id
      where mr.public_id = ${publicId} and ${this.reportScopeWhere(scope, 'mr')}
      limit 1
    `;
    if (!row) throw notFound('REPORT_NOT_FOUND');
    if (row.target_type === 'dm_message' && scope.platformRole === 'super_admin') {
      // Older reports can lack a snapshot. Resolve only this exact message with
      // its original author and a reporter who belongs to that conversation.
      if (typeof row.evidence_json?.messageText !== 'string') {
        const [message] = await this.database.sql`select jsonb_build_object(
          'type','dm_message','messageText',m.body,'messageAuthorId',m.sender_user_id,
          'conversationId',c.public_id,'messageCreatedAt',to_char(m.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        ) as evidence from dm_messages m join dm_conversations c on c.id=m.conversation_id
        join dm_participants p on p.conversation_id=c.id and p.user_id=${row.reporter_user_id}
        where m.public_id=${row.target_public_id} and m.sender_user_id=${row.target_user_id}
          and m.sender_user_id<>p.user_id and not exists(select 1 from account_closures ac where ac.user_id=m.sender_user_id and ac.status='erased')`;
        row.evidence_json = message?.evidence ?? null;
      }
      if (row.evidence_json)
        await this.auditInTx(
          this.database.sql,
          scope.userId,
          'report.dm_read',
          'report',
          publicId,
          { messageId: row.target_public_id },
        );
    }
    if (!row.evidence_json && ['post', 'comment'].includes(row.target_type)) {
      // Authorization belongs to the report's recorded scope. Only the reported
      // item is retrieved, including a soft-deleted item; never its conversation.
      const [content] =
        row.target_type === 'post'
          ? await this.database
              .sql`select ${this.database.sql.unsafe(postEvidenceSql('current'))} as evidence
            from posts p where p.public_id = ${row.target_public_id}`
          : await this.database
              .sql`select ${this.database.sql.unsafe(commentEvidenceSql('current'))} as evidence
            from post_comments pc where pc.public_id = ${row.target_public_id}`;
      row.evidence_json = content?.evidence ?? null;
    }
    return { report: toReport(row, true, scope.platformRole === 'super_admin') };
  }

  async reportMediaKey(scope: ViewerScope, publicId: string, mediaId: string): Promise<string> {
    // report() first enforces role and geographic scope for this exact report.
    await this.report(scope, publicId);
    const [row] = await this.database.sql`select mr.evidence_json from moderation_reports mr
      where mr.public_id = ${publicId} and ${this.reportScopeWhere(scope, 'mr')}`;
    const images = row?.evidence_json?.images as { id: string; storageKey: string }[] | undefined;
    const image = images?.find((item) => item.id === mediaId);
    if (image?.storageKey) return image.storageKey;
    const [current] = await this.database.sql`select pm.storage_key from post_media pm
      join posts p on p.id = pm.post_id
      join moderation_reports mr on mr.target_type = 'post' and mr.target_public_id = p.public_id
      where mr.public_id = ${publicId} and pm.id = ${mediaId} and mr.evidence_json is null
        and ${this.reportScopeWhere(scope, 'mr')}`;
    if (!current) throw notFound('MEDIA_NOT_FOUND');
    return current.storage_key;
  }

  async assignReport(scope: ViewerScope, publicId: string) {
    this.assertAdmin(scope);
    return this.transitionReport(scope, publicId, 'reviewing', 'assign', null, null);
  }

  async dismissReport(
    scope: ViewerScope,
    publicId: string,
    input: { resolutionCode: string; resolutionNote?: string | null | undefined },
  ) {
    return this.resolveReport(scope, publicId, {
      action: 'no_violation',
      resolutionNote:
        input.resolutionNote?.trim() || 'İnceleme sonucunda kural ihlali tespit edilmedi.',
    });
  }

  async resolveReport(
    scope: ViewerScope,
    publicId: string,
    input: { action: ModerationAction; resolutionNote: string },
  ) {
    this.assertAdmin(scope);
    const decision = resolveModerationReportSchema.parse(input);
    if (decision.action === 'remove_message')
      return this.removeReportedMessage(scope, publicId, decision);
    const recipients: string[] = [];
    const row = await this.database.sql.begin(async (sql) => {
      const [report] = await sql<ReportRow[]>`
        select ${this.database.sql.unsafe(reportSelectSql('mr'))} from moderation_reports mr
        where mr.public_id = ${publicId} and ${this.reportScopeWhere(scope, 'mr')} for update
      `;
      if (!report) throw notFound('REPORT_NOT_FOUND');
      if (['resolved', 'dismissed'].includes(report.status)) {
        throw moderationError(
          'REPORT_ALREADY_CLOSED',
          HttpStatus.CONFLICT,
          'Report already closed',
        );
      }
      if (
        !moderationActionsByTarget[
          report.target_type as z.infer<typeof moderationTargetTypeSchema>
        ]?.includes(decision.action)
      ) {
        throw moderationError(
          'REPORT_ACTION_INVALID',
          HttpStatus.BAD_REQUEST,
          'Action does not match report target',
        );
      }
      await this.completeReportRecipient(sql, report);
      const result = await this.applyReportAction(
        sql,
        scope,
        report,
        decision.action,
        decision.resolutionNote,
      );
      const status = decision.action === 'no_violation' ? 'dismissed' : 'resolved';
      const code = decision.action === 'no_violation' ? 'no_violation' : 'action_taken';
      const [updated] = await sql<ReportRow[]>`
        update moderation_reports mr set status = ${status}, resolution_code = ${code},
          resolution_note = ${decision.resolutionNote}, assigned_admin_user_id = ${scope.userId},
          resolved_at = now(), updated_at = now() where id = ${report.id}
        returning ${this.database.sql.unsafe(reportSelectSql('mr'))}
      `;
      await sql`insert into moderation_report_history (report_id, actor_user_id, from_status, to_status, action, note)
        values (${report.id}, ${scope.userId}, ${report.status}, ${status}, ${decision.action}, ${decision.resolutionNote})`;
      await this.auditInTx(
        sql,
        scope.userId,
        `report.${decision.action}`,
        report.target_type,
        report.target_public_id,
        { reportPublicId: publicId, resolutionCode: code, resolutionNote: decision.resolutionNote },
      );
      recipients.push(...(await this.notifyDecision(sql, report, decision.resolutionNote, result)));
      return updated;
    });
    this.emitDecisionUpdates(recipients);
    if (!row) throw notFound('REPORT_NOT_FOUND');
    return { report: toReport(row, true, scope.platformRole === 'super_admin') };
  }

  private async applyReportAction(
    sql: TransactionSql,
    scope: ViewerScope,
    report: ReportRow,
    action: ModerationAction,
    note: string,
  ): Promise<string> {
    if (action === 'no_violation')
      return 'İncelemede kural ihlali tespit edilmedi; herhangi bir yaptırım uygulanmadı.';
    if (action === 'warn_user') {
      if (!report.target_user_id) throw notFound('SANCTION_TARGET_NOT_FOUND');
      const target = await this.targetUserForAdmin(scope, report.target_user_id, sql);
      if (!target) throw notFound('SANCTION_TARGET_NOT_FOUND');
      await this.assertCanSanctionTarget(sql, scope, target.id);
      const [sanction] = await sql<{ id: string }[]>`insert into moderation_sanctions
        (target_user_id, target_province_id, target_district_id, sanction_type, reason_code, admin_note, issued_by_user_id, related_report_id)
        values (${target.id}, ${target.provinceId}, ${target.districtId}, 'warning', ${report.reason_code}, ${note}, ${scope.userId}, ${report.id}) returning id`;
      if (!sanction) throw new Error('Sanction was not created');
      await sql`insert into moderation_sanction_history (sanction_id, actor_user_id, to_status, action, note)
        values (${sanction.id}, ${scope.userId}, 'active', 'issue', ${note})`;
      return 'Kural ihlali nedeniyle ilgili kullanıcıya resmî uyarı verildi.';
    }
    // Both the report snapshot scope and the current content scope must authorize the action.
    const config = {
      remove_post: { table: 'posts', label: 'Paylaşım', status: 'deleted' },
      remove_comment: { table: 'post_comments', label: 'Yorum', status: 'deleted' },
      remove_review: { table: 'event_reviews', label: 'Değerlendirme', status: 'removed' },
      remove_story: { table: 'stories', label: 'Hikâye', status: null },
      remove_showcase_item: { table: 'showcase_items', label: 'Vitrin ilanı', status: 'removed' },
      suspend_group: { table: 'groups', label: 'Grup', status: 'suspended' },
      suspend_event: { table: 'events', label: 'Etkinlik', status: 'suspended' },
      suspend_organization: {
        table: 'organization_profiles',
        label: 'İşletme/kurum profili',
        status: 'suspended',
      },
      suspend_ad: { table: 'ad_campaigns', label: 'Reklam', status: 'suspended' },
    }[action as Exclude<ModerationAction, 'no_violation' | 'warn_user' | 'remove_message'>];
    if (!config)
      throw moderationError('REPORT_ACTION_INVALID', HttpStatus.BAD_REQUEST, 'Unsupported action');
    const geo = this.scopeWhere(scope, action === 'remove_comment' ? 'p' : 't');
    const parent = action === 'remove_comment' ? sql`join posts p on p.id = t.post_id` : sql``;
    const locks = action === 'remove_comment' ? sql`for update of t, p` : sql`for update of t`;
    const [target] = await sql<
      {
        id: string;
        status?: string;
        deleted_at?: Date | null;
        organization_id?: string;
        post_id?: string;
      }[]
    >`
      select t.* from ${sql(config.table)} t ${parent} where t.public_id = ${report.target_public_id} and ${geo} ${locks}`;
    if (!target) throw notFound('REPORT_TARGET_NOT_FOUND');
    const already = config.status ? target.status === config.status : Boolean(target.deleted_at);
    if (!already) {
      if (action === 'remove_story') {
        await sql`update stories set deleted_at = now() where id = ${target.id}`;
      } else if (action === 'remove_post' || action === 'remove_comment') {
        await sql`update ${sql(config.table)} set status = 'deleted', deleted_at = coalesce(deleted_at, now()), updated_at = now() where id = ${target.id}`;
        if (action === 'remove_comment' && target.status === 'published') {
          await sql`update posts set comment_count = greatest(comment_count - 1, 0), updated_at = now() where id = ${target.post_id!}`;
        }
      } else if (action === 'remove_review') {
        await sql`update event_reviews set status = 'removed', deleted_at = coalesce(deleted_at, now()), updated_at = now() where id = ${target.id}`;
      } else if (action === 'remove_showcase_item') {
        await sql`update showcase_items set status = 'removed', removed_at = now(), removed_by_user_id = ${scope.userId}, moderation_note = ${note.slice(0, 1000)}, updated_at = now() where id = ${target.id}`;
      } else {
        await sql`update ${sql(config.table)} set status = 'suspended', updated_at = now() where id = ${target.id}`;
        const history =
          action === 'suspend_group'
            ? ['group_status_history', 'group_id']
            : action === 'suspend_event'
              ? ['event_status_history', 'event_id']
              : action === 'suspend_ad'
                ? ['ad_status_history', 'campaign_id']
                : ['organization_status_history', 'profile_id'];
        await sql`insert into ${sql(history[0]!)} (${sql(history[1]!)}, from_status, to_status, actor_user_id, reason)
          values (${target.id}, ${target.status!}, 'suspended', ${scope.userId}, ${note.slice(0, 1000)})`;
      }
    }
    return `${config.label} ${already ? 'önceden ' : ''}${config.status === 'suspended' ? 'askıya alınmış durumda; yayında gösterilmiyor.' : 'kaldırılmış durumda; yayında gösterilmiyor.'}`;
  }

  private async completeReportRecipient(sql: TransactionSql, report: ReportRow) {
    if (report.target_user_id || report.target_type !== 'event') return;
    const [owner] = await sql<{ user_id: string | null }[]>`
      select coalesce(e.organizer_user_id,
        (select h.actor_user_id from event_status_history h where h.event_id=e.id and h.from_status is null order by h.created_at,h.id limit 1),
        (select g.creator_user_id from groups g where g.id=e.organizer_group_id)) as user_id
      from events e where e.public_id=${report.target_public_id}`;
    report.target_user_id = owner?.user_id ?? null;
    await sql`update moderation_reports set target_user_id=${report.target_user_id} where id=${report.id}`;
  }

  private async notifyDecision(
    sql: TransactionSql,
    report: ReportRow,
    note: string,
    result: string,
  ) {
    const recipients = [
      ...new Set(
        [report.reporter_user_id, report.target_user_id].filter((id): id is string => Boolean(id)),
      ),
    ];
    for (const recipientUserId of recipients) {
      const reporter = recipientUserId === report.reporter_user_id;
      await createSystemMessageInTransaction(sql, {
        recipientUserId,
        templateKey: 'moderation_decision',
        subject: reporter ? 'Şikâyetiniz sonuçlandı' : 'Hakkınızdaki şikâyet sonuçlandı',
        body: `${reporter ? 'İlettiğiniz şikâyet' : 'Hakkınızda iletilen şikâyet'} incelendi.\n\nSonuç: ${result}\n\nKararın gerekçesi: ${note}\n\nŞikâyet numarası: ${report.public_id}`,
        entityType: 'moderation_report',
        entityPublicId: report.public_id,
        metadata: { reportPublicId: report.public_id },
      });
    }
    return recipients;
  }

  private emitDecisionUpdates(recipients: string[]) {
    for (const recipientUserId of recipients)
      this.realtime?.emit({
        channel: 'notification',
        recipientUserId,
        type: 'notification.unread_count_invalidated',
        payload: {},
      });
  }

  async removeReportedMessage(
    scope: ViewerScope,
    publicId: string,
    input: { resolutionNote: string },
  ) {
    this.assertAdmin(scope);
    const recipients: string[] = [];
    const row = await this.database.sql.begin(async (sql) => {
      const [report] = await sql<ReportRow[]>`
        select ${this.database.sql.unsafe(reportSelectSql('mr'))}
        from moderation_reports mr
        where mr.public_id = ${publicId} and ${this.reportScopeWhere(scope, 'mr')}
        for update
      `;
      if (!report) throw notFound('REPORT_NOT_FOUND');
      if (!['dm_message', 'group_chat_message'].includes(report.target_type)) {
        throw moderationError(
          'REPORT_TARGET_NOT_MESSAGE',
          HttpStatus.BAD_REQUEST,
          'Message report required',
        );
      }
      const target = await this.lockReportedMessage(sql, scope, report);
      if (!target) throw notFound('REPORT_TARGET_NOT_FOUND');
      if (report.status === 'resolved' || report.status === 'dismissed') {
        const [removal] = await sql`
          select id from moderation_report_history
          where report_id = ${report.id} and action = 'remove_message'
        `;
        if (target.deleted_at && removal) return report;
        throw moderationError(
          'REPORT_ALREADY_CLOSED',
          HttpStatus.CONFLICT,
          'Report already closed',
        );
      }
      // Close this report even if the content was removed previously; preserve its remover.
      const table = report.target_type === 'dm_message' ? 'dm_messages' : 'group_channel_messages';
      await sql`
        update ${sql(table)} set deleted_at = now(), deleted_by_user_id = ${scope.userId}
        where public_id = ${report.target_public_id} and deleted_at is null
      `;
      const [updated] = await sql<ReportRow[]>`
        update moderation_reports mr
        set status = 'resolved', resolution_code = 'action_taken',
          resolution_note = ${input.resolutionNote}, assigned_admin_user_id = ${scope.userId},
          resolved_at = now(), updated_at = now()
        where mr.id = ${report.id}
        returning ${this.database.sql.unsafe(reportSelectSql('mr'))}
      `;
      await sql`
        insert into moderation_report_history (report_id, actor_user_id, from_status, to_status, action, note)
        values (${report.id}, ${scope.userId}, ${report.status}, 'resolved', 'remove_message', ${input.resolutionNote})
      `;
      await this.auditInTx(
        sql,
        scope.userId,
        'report.remove_message',
        report.target_type,
        report.target_public_id,
        {
          reportPublicId: publicId,
          resolutionCode: 'action_taken',
          resolutionNote: input.resolutionNote,
        },
      );
      recipients.push(
        ...(await this.notifyDecision(
          sql,
          report,
          input.resolutionNote,
          target.deleted_at
            ? 'Şikâyete konu mesaj daha önce kaldırılmış; görünür olmadığı doğrulandı.'
            : 'Şikâyete konu mesaj kaldırıldı.',
        )),
      );
      return updated;
    });
    this.emitDecisionUpdates(recipients);
    if (!row) throw notFound('REPORT_NOT_FOUND');
    return { report: toReport(row, true, scope.platformRole === 'super_admin') };
  }

  private async lockReportedMessage(sql: TransactionSql, scope: ViewerScope, report: ReportRow) {
    if (report.target_type === 'group_chat_message') {
      const [message] = await sql<{ deleted_at: Date | null }[]>`
        select m.deleted_at from group_channel_messages m
        join group_channels c on c.id = m.channel_id
        join groups g on g.id = c.group_id
        where m.public_id = ${report.target_public_id} and ${this.scopeWhere(scope, 'g')}
        for update of m, c, g
      `;
      return message;
    }
    const [message] = await sql<
      { deleted_at: Date | null; sender_user_id: string; event_id: string | null }[]
    >`
      select m.deleted_at, m.sender_user_id, c.event_id from dm_messages m
      join dm_conversations c on c.id = m.conversation_id
      where m.public_id = ${report.target_public_id}
      for update of m, c
    `;
    if (!message) return undefined;
    if (message.event_id) {
      const [event] = await sql`
        select e.id from events e
        where e.id = ${message.event_id} and ${this.scopeWhere(scope, 'e')} for update
      `;
      if (!event) return undefined;
    } else if (scope.platformRole !== 'super_admin') {
      const [location] = await sql`
        select ul.id from user_locations ul
        where ul.user_id = ${message.sender_user_id} and ul.is_active = true
          and ${this.scopeWhere(scope, 'ul')} for update
      `;
      if (!location) return undefined;
    }
    return message;
  }

  async createSanction(scope: ViewerScope, input: CreateModerationSanction) {
    this.assertAdmin(scope);
    if (input.sanctionType === 'permanent_closure' && scope.platformRole !== 'super_admin') {
      throw forbidden('SANCTION_REQUIRES_SUPER_ADMIN');
    }
    if (input.sanctionType === 'temporary_restriction' && !input.restrictionScope) {
      throw moderationError(
        'SANCTION_SCOPE_REQUIRED',
        HttpStatus.BAD_REQUEST,
        'Restriction scope required',
      );
    }
    const target = await this.targetUserForAdmin(scope, input.targetUserPublicId);
    if (!target) throw notFound('SANCTION_TARGET_NOT_FOUND');
    await this.assertCanSanctionTarget(this.database.sql, scope, target.id);
    const startsAt = input.startsAt
      ? new Date(input.startsAt).toISOString()
      : new Date().toISOString();
    const expiresAt = input.expiresAt ? new Date(input.expiresAt).toISOString() : null;
    if (expiresAt && (expiresAt <= startsAt || new Date(expiresAt).getTime() <= Date.now())) {
      throw moderationError(
        'SANCTION_WINDOW_INVALID',
        HttpStatus.BAD_REQUEST,
        'Invalid sanction duration',
      );
    }
    const [report] = input.relatedReportPublicId
      ? await this.database.sql<{ id: string }[]>`
          select id from moderation_reports mr
          where mr.public_id = ${input.relatedReportPublicId}
            and ${this.reportScopeWhere(scope, 'mr')}
          limit 1
        `
      : [];
    const row = await this.database.sql.begin(async (sql) => {
      const [created] = await sql<{ id: string }[]>`
        insert into moderation_sanctions (
          target_user_id, target_province_id, target_district_id, sanction_type,
          restriction_scope, reason_code, admin_note, starts_at, expires_at,
          issued_by_user_id, related_report_id
        )
        values (
          ${target.id}, ${target.provinceId}, ${target.districtId}, ${input.sanctionType},
          ${input.restrictionScope ?? null}, ${input.reasonCode}, ${input.adminNote},
          ${startsAt}, ${expiresAt}, ${scope.userId}, ${report?.id ?? null}
        )
        returning id
      `;
      if (!created) throw new Error('Sanction was not created');
      await sql`
        insert into moderation_sanction_history (sanction_id, actor_user_id, to_status, action, note)
        values (${created.id}, ${scope.userId}, 'active', 'issue', ${input.adminNote})
      `;
      await this.auditInTx(sql, scope.userId, 'sanction.issue', 'user', target.id, {
        sanctionType: input.sanctionType,
        restrictionScope: input.restrictionScope ?? null,
        reasonCode: input.reasonCode,
      });
      if (input.sanctionType === 'suspension') {
        await sql`update users set status = 'suspended', updated_at = now() where id = ${target.id}`;
        await sql`
          update sessions set revoked_at = now(), revoke_reason = 'suspension'
          where user_id = ${target.id} and revoked_at is null
        `;
      }
      if (input.sanctionType === 'permanent_closure') {
        await sql`update users set status = 'disabled', updated_at = now() where id = ${target.id}`;
        await sql`
          update sessions
          set revoked_at = now(), revoke_reason = 'permanent_closure'
          where user_id = ${target.id} and revoked_at is null
        `;
      }
      const [selected] = await sql<SanctionRow[]>`
        select ${this.database.sql.unsafe(sanctionSelectSql('ms'))}
        from moderation_sanctions ms
        where ms.id = ${created.id}
        limit 1
      `;
      if (!selected) throw new Error('Sanction was not selected');
      return selected;
    });
    return { sanction: toSanction(row) };
  }

  async sanctions(scope: ViewerScope, limit: number, cursor?: string) {
    this.assertAdmin(scope);
    await this.expireSanctions();
    const rows = await this.database.sql<SanctionRow[]>`
      select ${this.database.sql.unsafe(sanctionSelectSql('ms'))}
      from moderation_sanctions ms
      left join moderation_reports mr on mr.id = ms.related_report_id
      where ${this.sanctionScopeWhere(scope, 'ms')}
        and (${cursor ?? null}::uuid is null or ms.public_id < ${cursor ?? null})
      order by ms.created_at desc, ms.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      sanctions: page.map(toSanction),
      nextCursor: rows.length > limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async revokeSanction(scope: ViewerScope, publicId: string, reason: string) {
    this.assertAdmin(scope);
    const row = await this.database.sql.begin(async (sql) => {
      const [current] = await sql<SanctionRow[]>`
        select ${this.database.sql.unsafe(sanctionSelectSql('ms'))}
        from moderation_sanctions ms
        where ms.public_id = ${publicId} and ms.status = 'active'
          and ${this.sanctionScopeWhere(scope, 'ms')}
        for update of ms
      `;
      if (!current) throw notFound('SANCTION_NOT_FOUND');
      if (current.sanction_type === 'permanent_closure' && scope.platformRole !== 'super_admin') {
        throw forbidden('SANCTION_REQUIRES_SUPER_ADMIN');
      }
      await this.assertCanSanctionTarget(sql, scope, current.target_user_id);
      const [updated] = await sql<{ id: string }[]>`
        update moderation_sanctions
        set status = 'revoked'
        where id = ${current.id}
        returning id
      `;
      await sql`
        insert into moderation_sanction_history (sanction_id, actor_user_id, from_status, to_status, action, note)
        values (${current.id}, ${scope.userId}, ${current.status}, 'revoked', 'revoke', ${reason})
      `;
      await this.auditInTx(sql, scope.userId, 'sanction.revoke', 'sanction', publicId, {});
      await this.restoreUserStatusIfAllowed(sql, current.target_user_id);
      if (!updated) throw notFound('SANCTION_NOT_FOUND');
      const [selected] = await sql<SanctionRow[]>`
        select ${this.database.sql.unsafe(sanctionSelectSql('ms'))}
        from moderation_sanctions ms
        where ms.id = ${current.id}
        limit 1
      `;
      return selected ?? current;
    });
    return { sanction: toSanction(row) };
  }

  async assertMutationAllowed(
    userId: string,
    restrictionScope: ModerationRestrictionScope,
  ): Promise<void> {
    await this.expireSanctions();
    const [row] = await this.database.sql<
      { sanction_type: string; restriction_scope: string | null }[]
    >`
      select sanction_type, restriction_scope
      from moderation_sanctions
      where target_user_id = ${userId}
        and status = 'active'
        and starts_at <= now()
        and (expires_at is null or expires_at > now())
        and (
          sanction_type in ('suspension', 'permanent_closure')
          or (sanction_type = 'temporary_restriction' and restriction_scope::text = ${restrictionScope})
        )
      order by created_at desc
      limit 1
    `;
    if (row) throw forbidden('MODERATION_SANCTION_ACTIVE');
  }

  async createAppeal(userId: string, input: CreateModerationAppeal) {
    await this.expireSanctions();
    try {
      const [row] = await this.database.sql<AppealRow[]>`
        insert into moderation_appeals (sanction_id, user_id, message)
        select id, ${userId}, ${input.message}
        from moderation_sanctions
        where public_id = ${input.sanctionPublicId}
          and target_user_id = ${userId}
          and status in ('active', 'expired', 'revoked')
          and created_at >= now() - interval '30 days'
        returning ${this.database.sql.unsafe(appealSelectSql(null))}
      `;
      if (!row) throw notFound('APPEAL_SANCTION_NOT_FOUND');
      return { appeal: toAppeal(row) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw moderationError(
          'APPEAL_DUPLICATE_PENDING',
          HttpStatus.CONFLICT,
          'Appeal already pending',
        );
      }
      throw error;
    }
  }

  async myAppeals(userId: string, limit: number, cursor?: string) {
    const rows = await this.database.sql<AppealRow[]>`
      select ${this.database.sql.unsafe(appealSelectSql('ma'))}
      from moderation_appeals ma
      join moderation_sanctions ms on ms.id = ma.sanction_id
      where ma.user_id = ${userId}
        and (${cursor ?? null}::uuid is null or ma.public_id < ${cursor ?? null})
      order by ma.created_at desc, ma.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      appeals: page.map(toAppeal),
      nextCursor: rows.length > limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async appeals(scope: ViewerScope, limit: number, cursor?: string) {
    this.assertAdmin(scope);
    const rows = await this.database.sql<AppealRow[]>`
      select ${this.database.sql.unsafe(appealSelectSql('ma'))}
      from moderation_appeals ma
      join moderation_sanctions ms on ms.id = ma.sanction_id
      where ${this.sanctionScopeWhere(scope, 'ms')}
        and (${cursor ?? null}::uuid is null or ma.public_id < ${cursor ?? null})
      order by ma.created_at desc, ma.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      appeals: page.map(toAppeal),
      nextCursor: rows.length > limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async decideAppeal(
    scope: ViewerScope,
    publicId: string,
    decision: 'approved' | 'rejected',
    note?: string | null,
  ) {
    this.assertAdmin(scope);
    const row = await this.database.sql.begin(async (sql) => {
      const [appeal] = await sql<(AppealRow & { target_user_id: string })[]>`
        select ${this.database.sql.unsafe(appealSelectSql('ma'))}, ms.target_user_id
        from moderation_appeals ma
        join moderation_sanctions ms on ms.id = ma.sanction_id
        where ma.public_id = ${publicId} and ma.status = 'pending'
          and ${this.sanctionScopeWhere(scope, 'ms')}
        for update
      `;
      if (!appeal) throw notFound('APPEAL_NOT_FOUND');
      const [updated] = await sql<AppealRow[]>`
        update moderation_appeals ma
        set status = ${decision}, reviewed_by_user_id = ${scope.userId}, review_note = ${note ?? null}, reviewed_at = now()
        from moderation_sanctions ms
        where ma.id = ${appeal.id} and ms.id = ma.sanction_id
        returning ${this.database.sql.unsafe(appealSelectSql('ma'))}
      `;
      await this.auditInTx(sql, scope.userId, `appeal.${decision}`, 'appeal', publicId, {});
      if (decision === 'approved') {
        await sql`
          update moderation_sanctions
          set status = 'revoked'
          where id = ${appeal.sanction_id} and status = 'active'
        `;
        await sql`
          insert into moderation_sanction_history (sanction_id, actor_user_id, from_status, to_status, action, note)
          values (${appeal.sanction_id}, ${scope.userId}, 'active', 'revoked', 'appeal_approved', ${note ?? null})
        `;
        await this.restoreUserStatusIfAllowed(sql, appeal.target_user_id);
      }
      return updated;
    });
    if (!row) throw notFound('APPEAL_NOT_FOUND');
    return { appeal: toAppeal(row) };
  }

  async auditEvents(scope: ViewerScope, input: z.infer<typeof auditLogQuerySchema>) {
    this.assertAdmin(scope);
    return listAdminAudit(this.database, scope, input);
  }

  async suspiciousUploads(
    scope: ViewerScope,
    input: { cursor?: string | undefined; limit: number },
  ) {
    if (scope.platformRole !== 'super_admin') throw forbidden('ADMIN_FORBIDDEN');
    const cursor = input.cursor ?? null;
    const rows = await this.database.sql<SuspiciousUploadRow[]>`
      select
        se.id as public_id,
        se.user_id,
        up.username,
        nullif(trim(concat_ws(' ', up.first_name, up.last_name)), '') as display_name,
        se.outcome,
        se.metadata->>'filename' as filename,
        se.metadata->>'declaredMimeType' as declared_mime_type,
        se.metadata->>'surface' as surface,
        se.metadata->>'reason' as reason,
        case
          when (se.metadata->>'sizeBytes') ~ '^[0-9]+$'
            then (se.metadata->>'sizeBytes')::bigint
          else null
        end as size_bytes,
        se.correlation_id,
        se.created_at
      from security_events se
      left join user_profiles up on up.user_id = se.user_id
      where se.event_type = 'media.invalid_format'
        and (
          ${cursor}::uuid is null
          or (se.created_at, se.id) < (
            select cursor_event.created_at, cursor_event.id
            from security_events cursor_event
            where cursor_event.id = ${cursor}::uuid
          )
        )
      order by se.created_at desc, se.id desc
      limit ${input.limit + 1}
    `;
    const page = rows.slice(0, input.limit);
    return {
      events: page.map((row) => ({
        publicId: row.public_id,
        userId: row.user_id,
        username: row.username,
        displayName: row.display_name,
        outcome: row.outcome,
        filename: row.filename,
        declaredMimeType: row.declared_mime_type,
        surface: row.surface,
        reason: row.reason,
        sizeBytes: row.size_bytes === null ? null : Number(row.size_bytes),
        correlationId: row.correlation_id,
        createdAt: iso(row.created_at),
      })),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  private async transitionReport(
    scope: ViewerScope,
    publicId: string,
    toStatus: 'reviewing' | 'resolved' | 'dismissed',
    action: string,
    resolutionCode: string | null,
    resolutionNote: string | null,
  ) {
    const row = await this.database.sql.begin(async (sql) => {
      const [current] = await sql<ReportRow[]>`
        select ${this.database.sql.unsafe(reportSelectSql('mr'))}
        from moderation_reports mr
        where mr.public_id = ${publicId} and ${this.reportScopeWhere(scope, 'mr')}
        for update
      `;
      if (!current) throw notFound('REPORT_NOT_FOUND');
      if (current.status === 'resolved' || current.status === 'dismissed') {
        throw moderationError(
          'REPORT_ALREADY_CLOSED',
          HttpStatus.CONFLICT,
          'Report already closed',
        );
      }
      const [updated] = await sql<ReportRow[]>`
        update moderation_reports mr
        set status = ${toStatus},
            assigned_admin_user_id = coalesce(mr.assigned_admin_user_id, ${scope.userId}),
            resolution_code = ${resolutionCode},
            resolution_note = ${resolutionNote},
            resolved_at = case when ${toStatus} in ('resolved', 'dismissed') then now() else null end,
            updated_at = now()
        where mr.id = ${current.id}
        returning ${this.database.sql.unsafe(reportSelectSql('mr'))}
      `;
      await sql`
        insert into moderation_report_history (report_id, actor_user_id, from_status, to_status, action, note)
        values (${current.id}, ${scope.userId}, ${current.status}, ${toStatus}, ${action}, ${resolutionNote})
      `;
      await this.auditInTx(sql, scope.userId, `report.${action}`, 'report', publicId, {
        resolutionCode,
      });
      return updated;
    });
    if (!row) throw notFound('REPORT_NOT_FOUND');
    return { report: toReport(row, true, scope.platformRole === 'super_admin') };
  }

  private async resolveEventConversationPeer(
    scope: ViewerScope,
    conversationPublicId: string,
  ): Promise<ResolvedTarget | null> {
    const [row] = await this.database.sql<ResolvedTarget[]>`
      select peer.user_id as "targetUserId", e.province_id as "provinceId",
        e.district_id as "districtId", e.scope::text as "geoScope", up.username as summary,
        jsonb_build_object(
          'type', 'event_dm_peer',
          'conversationId', c.public_id,
          'eventId', e.public_id
        ) as evidence
      from dm_conversations c
      join events e on e.id = c.event_id and e.organizer_type = 'user'
      join dm_participants me
        on me.conversation_id = c.id and me.user_id = ${scope.userId}
      join dm_participants peer
        on peer.conversation_id = c.id and peer.user_id <> ${scope.userId}
      join user_profiles up on up.user_id = peer.user_id
      where c.public_id = ${conversationPublicId}
        and e.organizer_user_id in (c.user_low_id, c.user_high_id)
        and exists (
          select 1 from event_participations ep
          where ep.event_id = e.id
            and ep.user_id = case
              when c.user_low_id = e.organizer_user_id then c.user_high_id
              else c.user_low_id
            end
        )
        and ${this.viewerScopeWhere(scope, 'e')}
      limit 1
    `;
    return row ?? null;
  }

  private async resolveEventConversationMessage(
    scope: ViewerScope,
    conversationPublicId: string,
    messagePublicId: string,
  ): Promise<ResolvedTarget | null> {
    const [row] = await this.database.sql<ResolvedTarget[]>`
      select m.sender_user_id as "targetUserId", e.province_id as "provinceId",
        e.district_id as "districtId", e.scope::text as "geoScope",
        left(m.body, 240) as summary,
        jsonb_build_object(
          'type', 'event_dm_message',
          'messageText', m.body,
          'messageAuthorId', m.sender_user_id,
          'conversationId', c.public_id,
          'eventId', e.public_id,
          'messageCreatedAt', to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        ) as evidence
      from dm_messages m
      join dm_conversations c on c.id = m.conversation_id
      join events e on e.id = c.event_id and e.organizer_type = 'user'
      join dm_participants me
        on me.conversation_id = c.id and me.user_id = ${scope.userId}
      where c.public_id = ${conversationPublicId}
        and m.public_id = ${messagePublicId}
        and m.deleted_at is null
        and m.sender_user_id <> ${scope.userId}
        and e.organizer_user_id in (c.user_low_id, c.user_high_id)
        and exists (
          select 1 from event_participations ep
          where ep.event_id = e.id
            and ep.user_id = case
              when c.user_low_id = e.organizer_user_id then c.user_high_id
              else c.user_low_id
            end
        )
        and ${this.viewerScopeWhere(scope, 'e')}
      limit 1
    `;
    return row ?? null;
  }

  private async resolveTarget(
    scope: ViewerScope,
    type: string,
    publicId: string,
  ): Promise<ResolvedTarget | null> {
    if (type === 'dm_message') {
      const [conversation] = await this.database.sql<
        { public_id: string; event_id: string | null }[]
      >`
        select c.public_id, c.event_id from dm_messages m
        join dm_conversations c on c.id = m.conversation_id
        join dm_participants me on me.conversation_id = c.id and me.user_id = ${scope.userId}
        where m.public_id = ${publicId} and m.deleted_at is null
          and m.sender_user_id <> ${scope.userId}
      `;
      if (!conversation) return null;
      if (conversation.event_id) {
        return this.resolveEventConversationMessage(scope, conversation.public_id, publicId);
      }
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select m.sender_user_id as "targetUserId", ul.province_id as "provinceId",
          ul.district_id as "districtId", 'district'::text as "geoScope", left(m.body, 240) as summary,
          jsonb_build_object('type', 'dm_message', 'messageText', m.body,
            'messageAuthorId', m.sender_user_id, 'conversationId', c.public_id,
            'messageCreatedAt', to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) as evidence
        from dm_messages m
        join dm_conversations c on c.id = m.conversation_id and c.event_id is null
        join dm_participants me on me.conversation_id = c.id and me.user_id = ${scope.userId}
        left join user_locations ul on ul.user_id = m.sender_user_id and ul.is_active = true
        where m.public_id = ${publicId} and m.deleted_at is null and m.sender_user_id <> ${scope.userId}
      `;
      return row ?? null;
    }
    if (type === 'group_chat_message') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select m.sender_user_id as "targetUserId", g.province_id as "provinceId",
          g.district_id as "districtId", g.scope::text as "geoScope", left(m.body, 240) as summary,
          jsonb_build_object('type', 'group_chat_message', 'messageText', m.body,
            'messageAuthorId', m.sender_user_id, 'groupId', g.public_id, 'channelId', c.id,
            'messageCreatedAt', to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) as evidence
        from group_channel_messages m
        join group_channels c on c.id = m.channel_id and c.status = 'active'
        join groups g on g.id = c.group_id and g.status not in ('suspended', 'archived', 'rejected')
        join group_memberships gm on gm.group_id = g.id and gm.user_id = ${scope.userId} and gm.status = 'active'
        where m.public_id = ${publicId} and m.deleted_at is null and m.sender_user_id <> ${scope.userId}
          and not exists (select 1 from user_blocks b
            where (b.blocker_user_id = ${scope.userId} and b.blocked_user_id = m.sender_user_id)
              or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = ${scope.userId}))
          and not exists (select 1 from user_mutes mu
            where mu.muter_user_id = ${scope.userId} and mu.muted_user_id = m.sender_user_id)
      `;
      return row ?? null;
    }
    if (type === 'review') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select r.user_id as "targetUserId", r.province_id as "provinceId", r.district_id as "districtId",
          r.scope::text as "geoScope", left(r.body, 160) as summary,
          jsonb_build_object('type', 'review', 'body', r.body, 'rating', r.rating,
            'eventTitle', e.title, 'businessName', op.display_name,
            'createdAt', to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) as evidence
        from event_reviews r join events e on e.id = r.event_id
        join users u on u.id = r.user_id
        left join organization_profiles op on op.id = r.organization_profile_id
        left join organizations o on o.id = op.organization_id
        where r.public_id = ${publicId} and r.status = 'published' and r.user_id <> ${scope.userId}
          and u.status = 'active' and e.status in ('published', 'completed') and e.ends_at <= now()
          and not exists (select 1 from user_blocks b where
            (b.blocker_user_id = ${scope.userId} and b.blocked_user_id = r.user_id)
            or (b.blocker_user_id = r.user_id and b.blocked_user_id = ${scope.userId}))
          and ((r.province_id = ${scope.provinceId} and (r.scope = 'province' or r.district_id = ${scope.districtId}) and (r.target = 'event' or (op.status = 'active' and o.status = 'active'
              and op.province_id = ${scope.provinceId} and op.district_id = ${scope.districtId})))
            or (r.target = 'business' and (o.owner_user_id = ${scope.userId}
              or exists (select 1 from organization_memberships om where om.organization_id = o.id
                and (om.profile_id is null or om.profile_id = op.id) and om.user_id = ${scope.userId} and om.status = 'active'))))
        limit 1`;
      return row ?? null;
    }
    if (type === 'user') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select u.id as "targetUserId", ul.province_id as "provinceId", ul.district_id as "districtId",
          'district'::text as "geoScope", up.username as summary
        from users u
        join user_profiles up on up.user_id = u.id
        left join user_locations ul on ul.user_id = u.id and ul.is_active = true
        where u.id = ${publicId} and u.id <> ${scope.userId} and ${this.viewerScopeWhere(scope, 'ul')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'post') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select p.author_user_id as "targetUserId", p.province_id as "provinceId", p.district_id as "districtId",
          p.scope::text as "geoScope", left(coalesce(p.body, 'post'), 160) as summary,
          ${this.database.sql.unsafe(postEvidenceSql('snapshot'))} as evidence
        from posts p
        where p.public_id = ${publicId} and p.status = 'published' and ${this.viewerScopeWhere(scope, 'p')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'comment') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select pc.author_user_id as "targetUserId", p.province_id as "provinceId", p.district_id as "districtId",
          p.scope::text as "geoScope", left(pc.body, 160) as summary,
          ${this.database.sql.unsafe(commentEvidenceSql('snapshot'))} as evidence
        from post_comments pc
        join posts p on p.id = pc.post_id
        where pc.public_id = ${publicId} and pc.status = 'published' and p.status = 'published'
          and ${this.viewerScopeWhere(scope, 'p')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'group') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select g.creator_user_id as "targetUserId", g.province_id as "provinceId",
          g.district_id as "districtId", g.scope::text as "geoScope", g.name as summary
        from groups g
        where g.public_id = ${publicId} and ${this.viewerScopeWhere(scope, 'g')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'event') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select coalesce(e.organizer_user_id,
          (select h.actor_user_id from event_status_history h where h.event_id=e.id and h.from_status is null order by h.created_at,h.id limit 1),
          (select g.creator_user_id from groups g where g.id=e.organizer_group_id)) as "targetUserId", e.province_id as "provinceId",
          e.district_id as "districtId", e.scope::text as "geoScope", e.title as summary
        from events e
        where e.public_id = ${publicId} and ${this.viewerScopeWhere(scope, 'e')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'organization_profile') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select o.owner_user_id as "targetUserId", op.province_id as "provinceId",
          op.district_id as "districtId", 'district'::text as "geoScope", op.display_name as summary
        from organization_profiles op
        join organizations o on o.id = op.organization_id
        where op.public_id = ${publicId} and ${this.viewerScopeWhere(scope, 'op')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'ad_campaign') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select ac.created_by_user_id as "targetUserId", ac.province_id as "provinceId",
          ac.district_id as "districtId", ac.target_scope::text as "geoScope", ac.title as summary
        from ad_campaigns ac
        where ac.public_id = ${publicId} and ${this.viewerScopeWhere(scope, 'ac')}
        limit 1
      `;
      return row ?? null;
    }
    if (type === 'story') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select s.user_id as "targetUserId", s.province_id as "provinceId",
          s.district_id as "districtId", 'district'::text as "geoScope",
          left(coalesce(s.text, 'story'), 160) as summary
        from stories s
        where s.public_id = ${publicId}
          and s.deleted_at is null
          and s.expires_at > now()
          and ${this.viewerScopeWhere(scope, 's')}
        limit 1
      `;
      return row ?? null;
    }

    if (type === 'showcase_item') {
      const [row] = await this.database.sql<ResolvedTarget[]>`
        select si.owner_user_id as "targetUserId", si.province_id as "provinceId",
          si.district_id as "districtId", 'district'::text as "geoScope",
          left(si.title, 160) as summary
        from showcase_items si
        where si.public_id = ${publicId}
          and si.status in ('active', 'reserved', 'sold')
          and ${this.viewerScopeWhere(scope, 'si')}
        limit 1
      `;
      return row ?? null;
    }
    return null;
  }

  private async targetUserForAdmin(
    scope: ViewerScope,
    userId: string,
    sql: DatabaseClient['sql'] | TransactionSql = this.database.sql,
  ) {
    const [row] = await sql<{ id: string; provinceId: string | null; districtId: string | null }[]>`
      select u.id, ul.province_id as "provinceId", ul.district_id as "districtId"
      from users u
      left join user_locations ul on ul.user_id = u.id and ul.is_active = true
      where u.id = ${userId} and ${this.scopeWhere(scope, 'ul')}
      limit 1
    `;
    return row ?? null;
  }

  private async assertCanSanctionTarget(sql: Query, scope: ViewerScope, targetUserId: string) {
    if (targetUserId === scope.userId) throw forbidden('SANCTION_SELF_FORBIDDEN');
    const [targetRole] = await sql<{ role: string }[]>`
      select role::text
      from platform_role_assignments
      where user_id = ${targetUserId} and active = true and revoked_at is null
      order by case role when 'super_admin' then 1 when 'province_admin' then 2 else 3 end
      limit 1
    `;
    if (targetRole?.role === 'super_admin' && scope.platformRole !== 'super_admin') {
      throw forbidden('SANCTION_PRIVILEGED_TARGET_FORBIDDEN');
    }
  }

  private async activeSanctionsForUsers(userIds: string[]) {
    const result = new Map<string, ReturnType<typeof toSanction>[]>();
    if (userIds.length === 0) return result;
    const rows = await this.database.sql<SanctionRow[]>`
      select ${this.database.sql.unsafe(sanctionSelectSql('ms'))}
      from moderation_sanctions ms
      left join moderation_reports mr on mr.id = ms.related_report_id
      where ms.target_user_id = any(${userIds}::uuid[])
        and ms.status = 'active'
        and ms.starts_at <= now()
        and (ms.expires_at is null or ms.expires_at > now())
      order by ms.created_at desc
    `;
    for (const row of rows) {
      const list = result.get(row.target_user_id) ?? [];
      list.push(toSanction(row));
      result.set(row.target_user_id, list);
    }
    return result;
  }

  private async expireSanctions(targetUserId?: string) {
    await this.database.sql.begin(async (sql) => {
      const expired = await sql<{ target_user_id: string; sanction_type: string }[]>`
        update moderation_sanctions
        set status = 'expired'
        where status = 'active' and expires_at is not null and expires_at <= now()
          and (${targetUserId ?? null}::uuid is null or target_user_id = ${targetUserId ?? null})
        returning target_user_id, sanction_type
      `;
      const userIds = new Set(
        expired
          .filter(
            (row) =>
              row.sanction_type === 'suspension' || row.sanction_type === 'permanent_closure',
          )
          .map((row) => row.target_user_id),
      );
      for (const userId of userIds) {
        await this.restoreUserStatusIfAllowed(sql, userId);
      }
    });
  }

  private async restoreUserStatusIfAllowed(sql: Query, userId: string) {
    await sql`select id from users where id = ${userId} for update`;
    const [active] = await sql<{ id: string }[]>`
      select id
      from moderation_sanctions
      where target_user_id = ${userId}
        and status = 'active'
        and starts_at <= now()
        and (expires_at is null or expires_at > now())
        and sanction_type in ('suspension', 'permanent_closure')
      limit 1
    `;
    if (!active) {
      await sql`update users set status = 'active', updated_at = now() where id = ${userId} and status in ('suspended', 'disabled') and not exists(select 1 from account_closures where user_id=${userId} and status in ('approved','erased'))`;
    }
  }

  private assertAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') throw forbidden('ADMIN_FORBIDDEN');
  }

  private communityApplicationScopeWhere(scope: ViewerScope) {
    if (scope.platformRole === 'super_admin') return this.database.sql`true`;
    if (scope.platformRole === 'province_admin') {
      return this.database.sql`(
        cra.province_id = ${scope.adminProvinceId}
        or exists (
          select 1 from groups g
          where g.id = cra.group_id and g.province_id = ${scope.adminProvinceId}
        )
      )`;
    }
    if (scope.platformRole === 'district_admin') {
      return this.database.sql`(
        cra.district_id = ${scope.adminDistrictId}
        or exists (
          select 1 from groups g
          where g.id = cra.group_id and g.district_id = ${scope.adminDistrictId}
        )
      )`;
    }
    return this.database.sql`false`;
  }

  private scopeWhere(scope: ViewerScope, alias: string) {
    if (scope.platformRole === 'super_admin') return this.database.sql`true`;
    if (scope.platformRole === 'province_admin')
      return this.database
        .sql`${this.database.sql.unsafe(`${alias}.province_id`)} = ${scope.adminProvinceId}`;
    if (scope.platformRole === 'district_admin')
      return this.database
        .sql`${this.database.sql.unsafe(`${alias}.province_id`)} = ${scope.adminProvinceId} and ${this.database.sql.unsafe(`${alias}.district_id`)} = ${scope.adminDistrictId}`;
    return this.database.sql`false`;
  }

  private reportScopeWhere(scope: ViewerScope, alias: string) {
    if (scope.platformRole === 'super_admin') return this.database.sql`true`;
    if (scope.platformRole === 'province_admin')
      return this.database
        .sql`${this.database.sql.unsafe(`${alias}.target_province_id`)} = ${scope.adminProvinceId}`;
    if (scope.platformRole === 'district_admin')
      return this.database
        .sql`${this.database.sql.unsafe(`${alias}.target_province_id`)} = ${scope.adminProvinceId} and ${this.database.sql.unsafe(`${alias}.target_district_id`)} = ${scope.adminDistrictId}`;
    return this.database.sql`false`;
  }

  private sanctionScopeWhere(scope: ViewerScope, alias: string) {
    if (scope.platformRole === 'super_admin') return this.database.sql`true`;
    if (scope.platformRole === 'province_admin')
      return this.database
        .sql`${this.database.sql.unsafe(`${alias}.target_province_id`)} = ${scope.adminProvinceId}`;
    if (scope.platformRole === 'district_admin')
      return this.database
        .sql`${this.database.sql.unsafe(`${alias}.target_province_id`)} = ${scope.adminProvinceId} and ${this.database.sql.unsafe(`${alias}.target_district_id`)} = ${scope.adminDistrictId}`;
    return this.database.sql`false`;
  }

  private viewerScopeWhere(scope: ViewerScope, alias: string) {
    return this.database.sql`
      ${this.database.sql.unsafe(`${alias}.province_id`)} = ${scope.provinceId}
      and (
        ${this.database.sql.unsafe(`${alias}.district_id`)} is null
        or ${this.database.sql.unsafe(`${alias}.district_id`)} = ${scope.districtId}
      )
    `;
  }

  private async auditInTx(
    sql: Query,
    actorUserId: string,
    action: string,
    targetType: string,
    targetPublicId: string,
    metadata: Record<string, unknown>,
  ) {
    await sql`
      insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
      values (${actorUserId}, ${action}, ${targetType}, ${targetPublicId}, ${JSON.stringify(metadata)}::jsonb, ${auditScopeColumns(sql, actorUserId)})
    `;
  }
}

interface UserRow {
  id: string;
  public_id: string;
  status: 'active' | 'suspended' | 'disabled';
  created_at: Date | string;
  first_name: string;
  last_name: string;
  username: string;
  province_id: string | null;
  district_id: string | null;
  premium_expires_at: Date | string | null;
  open_reports: number;
  total_reports: number;
}

interface ReportRow {
  id: string;
  public_id: string;
  reporter_user_id: string;
  target_type: string;
  target_user_id: string | null;
  target_public_id: string;
  target_summary: string | null;
  reason_code: string;
  description: string | null;
  status: string;
  assigned_admin_user_id: string | null;
  resolution_code: string | null;
  resolution_note: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  resolved_at: Date | string | null;
  reporter_username?: string | null;
  evidence_json: Record<string, unknown> | null;
}

interface SanctionRow {
  id: string;
  public_id: string;
  target_user_id: string;
  sanction_type: string;
  restriction_scope: string | null;
  reason_code: string;
  admin_note: string;
  starts_at: Date | string;
  expires_at: Date | string | null;
  status: string;
  issued_by_user_id: string;
  related_report_public_id: string | null;
  created_at: Date | string;
}

interface AppealRow {
  id: string;
  public_id: string;
  sanction_id: string;
  sanction_public_id: string;
  user_id: string;
  message: string;
  status: string;
  reviewed_by_user_id: string | null;
  review_note: string | null;
  created_at: Date | string;
  reviewed_at: Date | string | null;
}

interface SuspiciousUploadRow {
  public_id: string;
  user_id: string | null;
  username: string | null;
  display_name: string | null;
  outcome: string;
  filename: string | null;
  declared_mime_type: string | null;
  surface: string | null;
  reason: string | null;
  size_bytes: string | number | null;
  correlation_id: string;
  created_at: Date | string;
}

interface ResolvedTarget {
  targetUserId: string | null;
  provinceId: string | null;
  districtId: string | null;
  geoScope: string | null;
  summary: string | null;
  evidence?: Record<string, unknown>;
}

function col(alias: string | null, name: string): string {
  return alias ? `${alias}.${name}` : name;
}

function reportSelectSql(alias: string | null) {
  return `
    ${col(alias, 'id')}, ${col(alias, 'public_id')}, ${col(alias, 'reporter_user_id')},
    ${col(alias, 'target_type')}::text, ${col(alias, 'target_user_id')}, ${col(alias, 'target_public_id')}::text,
    ${col(alias, 'target_summary')}, ${col(alias, 'reason_code')}::text,
    ${col(alias, 'description')}, ${col(alias, 'status')}::text,
    ${col(alias, 'assigned_admin_user_id')}, ${col(alias, 'resolution_code')}::text,
    ${col(alias, 'resolution_note')}, ${col(alias, 'created_at')},
    ${col(alias, 'updated_at')}, ${col(alias, 'resolved_at')}, ${col(alias, 'evidence_json')}
  `;
}

function sanctionSelectSql(alias: string | null) {
  return `
    ${col(alias, 'id')}, ${col(alias, 'public_id')}, ${col(alias, 'target_user_id')},
    ${col(alias, 'sanction_type')}::text, ${col(alias, 'restriction_scope')}::text,
    ${col(alias, 'reason_code')}::text, ${col(alias, 'admin_note')}, ${col(alias, 'starts_at')},
    ${col(alias, 'expires_at')}, ${col(alias, 'status')}::text, ${col(alias, 'issued_by_user_id')},
    (select public_id from moderation_reports where id = ${col(alias, 'related_report_id')}) as related_report_public_id,
    ${col(alias, 'created_at')}
  `;
}

function appealSelectSql(alias: string | null) {
  return `
    ${col(alias, 'id')}, ${col(alias, 'public_id')}, ${col(alias, 'sanction_id')},
    (select public_id from moderation_sanctions where id = ${col(alias, 'sanction_id')}) as sanction_public_id,
    ${col(alias, 'user_id')}, ${col(alias, 'message')}, ${col(alias, 'status')}::text,
    ${col(alias, 'reviewed_by_user_id')}, ${col(alias, 'review_note')},
    ${col(alias, 'created_at')}, ${col(alias, 'reviewed_at')}
  `;
}

function toReport(row: ReportRow, admin: boolean, readDm = false) {
  const hideDm = row.target_type === 'dm_message' && !readDm;
  const evidence = hideDm ? null : row.evidence_json;
  const publicEvidence =
    evidence && (evidence.type === 'post' || evidence.type === 'comment')
      ? {
          ...evidence,
          images: ((evidence.images ?? []) as { id: string }[]).map((item) => ({
            id: item.id,
            url: `/api/v1/admin/moderation/reports/${row.public_id}/media/${item.id}`,
          })),
        }
      : evidence;
  return {
    publicId: row.public_id,
    ...(admin ? { reporterUserId: row.reporter_user_id } : {}),
    targetType: row.target_type,
    targetPublicId: row.target_public_id,
    reasonCode: row.reason_code,
    description: row.description,
    status: row.status,
    assignedAdminUserId: row.assigned_admin_user_id,
    resolutionCode: row.resolution_code,
    resolutionNote: row.resolution_note,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    resolvedAt: isoNullable(row.resolved_at),
    targetSummary: admin && !hideDm ? row.target_summary : undefined,
    reporterSummary: admin ? (row.reporter_username ?? null) : undefined,
    evidence: admin ? (publicEvidence ?? undefined) : undefined,
  };
}

function toSanction(row: SanctionRow) {
  return {
    publicId: row.public_id,
    targetUserId: row.target_user_id,
    sanctionType: row.sanction_type,
    restrictionScope: row.restriction_scope,
    reasonCode: row.reason_code,
    adminNote: row.admin_note,
    startsAt: iso(row.starts_at),
    expiresAt: isoNullable(row.expires_at),
    status: row.status,
    issuedByUserId: row.issued_by_user_id,
    relatedReportPublicId: row.related_report_public_id,
    createdAt: iso(row.created_at),
  };
}

function toAppeal(row: AppealRow) {
  return {
    publicId: row.public_id,
    sanctionPublicId: row.sanction_public_id,
    userId: row.user_id,
    message: row.message,
    status: row.status,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewNote: row.review_note,
    createdAt: iso(row.created_at),
    reviewedAt: isoNullable(row.reviewed_at),
  };
}

function toAdminUser(row: UserRow, activeSanctions: ReturnType<typeof toSanction>[]) {
  return {
    publicId: row.public_id,
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    provinceId: row.province_id,
    districtId: row.district_id,
    accountStatus: row.status,
    premium: {
      isPremium: row.premium_expires_at != null,
      premiumExpiresAt: isoNullable(row.premium_expires_at),
    },
    createdAt: iso(row.created_at),
    activeSanctions,
    reportSummary: { open: row.open_reports, total: row.total_reports },
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function isoNullable(value: Date | string | null): string | null {
  return value ? iso(value) : null;
}

function notFound(code: string): HttpException {
  return moderationError(code, HttpStatus.NOT_FOUND, 'Not found');
}

function forbidden(code: string): HttpException {
  return moderationError(code, HttpStatus.FORBIDDEN, 'Forbidden');
}

function moderationError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

// Identifiers and source are fixed application constants, never request input.
function postEvidenceSql(source: 'snapshot' | 'current') {
  return `jsonb_build_object('type', 'post', 'body', coalesce(p.body, ''),
    'authorName', (select username from user_profiles where user_id = p.author_user_id),
    'createdAt', to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'source', '${source}', 'images', coalesce((select jsonb_agg(
      jsonb_build_object('id', pm.id, 'storageKey', pm.storage_key) order by pm.position)
      from post_media pm where pm.post_id = p.id), '[]'::jsonb))`;
}
function commentEvidenceSql(source: 'snapshot' | 'current') {
  return `jsonb_build_object('type', 'comment', 'body', pc.body,
    'authorName', (select username from user_profiles where user_id = pc.author_user_id),
    'createdAt', to_char(pc.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'source', '${source}', 'images', '[]'::jsonb)`;
}
