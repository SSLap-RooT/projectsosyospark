import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import type {
  NewsDecision,
  NewsEligibility,
  NewsItem,
  NewsListQuery,
  NewsSubmission,
  ReporterDecision,
  ReporterListQuery,
} from '@sosyospark/contracts';
import { DATABASE_CLIENT } from '../tokens.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { createSystemMessageInTransaction } from '../system-messages/system-messages.service.js';
import {
  canApproveOwnNews,
  canReviewNews,
  NEWS_DAILY_LIMIT,
  REPORTER_THRESHOLD,
  validNewsMedia,
} from './news-policy.js';

type NewsRow = {
  id: string;
  public_id: string;
  author_user_id: string;
  province_id: string;
  district_id: string;
  post_id: string | null;
  status: NewsItem['status'];
  current_revision: number;
  published_revision: number | null;
  reason: string | null;
  created_at: Date;
  first_approved_at: Date | null;
};
type Upload = { id: string; media_type: string; has_audio: boolean | null; status: string };
export const newsError = (code: string, status = 400) =>
  new HttpException({ code, message: code }, status);

@Injectable()
export class NewsRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  private unlimitedFor(sql: DatabaseClient['sql'] | TransactionSql, scope: ViewerScope) {
    return sql`(exists (
      select 1 from editorial_ai_agents where publisher_user_id = ${scope.userId}
        and province_id = ${scope.provinceId} and (district_id is null or district_id = ${scope.districtId})
    ) or exists (select 1 from editorial_ai_settings where publisher_user_id = ${scope.userId}))`;
  }

  async eligibility(scope: ViewerScope): Promise<NewsEligibility> {
    const sql = this.database.sql;
    const [row] = await sql<NewsEligibility[]>`
      select p.id as "provinceId", p.name as "provinceName",
        ${this.unlimitedFor(sql, scope)} as unlimited,
        (select count(*)::int from local_news n where n.author_user_id = ${scope.userId}
          and (n.created_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date) as "submissionsToday",
        (select count(*)::int from local_news n where n.author_user_id = ${scope.userId}
          and n.province_id = p.id and n.first_approved_at is not null) as "approvedCount",
        coalesce((select r.status from local_reporters r where r.user_id = ${scope.userId}
          and r.province_id = p.id), 'none') as "reporterStatus"
      from provinces p where p.id = ${scope.provinceId}
    `;
    if (!row) throw newsError('NEWS_LOCATION_REQUIRED', 409);
    return { ...row, dailyLimit: NEWS_DAILY_LIMIT, reporterThreshold: REPORTER_THRESHOLD };
  }

  async submit(scope: ViewerScope, input: NewsSubmission, publicId?: string): Promise<string> {
    return this.database.sql.begin(async (sql) => {
      // A stable user-row lock serializes submissions, approvals and badge changes across provinces.
      await this.lockUser(sql, scope.userId);
      const [location] = await sql<{ province_id: string; district_id: string }[]>`
        select province_id, district_id from user_locations where user_id = ${scope.userId} and is_active = true for update
      `;
      if (
        !location ||
        location.province_id !== scope.provinceId ||
        location.district_id !== scope.districtId
      )
        throw newsError('NEWS_LOCATION_CHANGED', 409);
      await this.assertAuthorAllowed(sql, scope.userId);
      let news: NewsRow;
      if (publicId) {
        news = await this.lockNews(sql, publicId);
        if (news.author_user_id !== scope.userId) throw newsError('NEWS_NOT_FOUND', 404);
        if (news.status === 'removed') throw newsError('NEWS_REMOVED', 409);
        if (news.province_id !== location.province_id)
          throw newsError('NEWS_LOCATION_CHANGED', 409);
        if (input.expectedRevision !== news.current_revision)
          throw newsError('NEWS_REVISION_CONFLICT', 409);
        news.current_revision += 1;
      } else {
        if (input.expectedRevision !== undefined) throw newsError('NEWS_REVISION_CONFLICT', 409);
        const [limit] = await sql<{ count: number; unlimited: boolean }[]>`
          select ${this.unlimitedFor(sql, scope)} as unlimited, count(*)::int from local_news where author_user_id = ${scope.userId}
            and (created_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date
        `;
        if (!limit?.unlimited && (limit?.count ?? 0) >= NEWS_DAILY_LIMIT)
          throw newsError('NEWS_DAILY_LIMIT', 429);
        const [created] = await sql<NewsRow[]>`
          insert into local_news (author_user_id, province_id, district_id)
          values (${scope.userId}, ${location.province_id}, ${location.district_id}) returning *
        `;
        if (!created) throw new Error('News insert failed');
        news = created;
      }
      const uploads = await sql<Upload[]>`
        select u.id, u.media_type, u.has_audio, u.status from post_media_uploads u
        where u.id in ${sql(input.mediaTokens)} and u.owner_user_id = ${scope.userId}
          and (u.status = 'pending' or exists (select 1 from local_news_revision_media rm
            where rm.news_id = ${news.id} and rm.upload_id = u.id))
        order by u.id for update of u
      `;
      if (uploads.length !== input.mediaTokens.length || !validNewsMedia(input.body, uploads))
        throw newsError('NEWS_MEDIA_INVALID');
      await sql`
        insert into local_news_revisions (news_id, revision, title, body, original_media_confirmed, public_archive, category)
        values (${news.id}, ${news.current_revision}, ${input.title}, ${input.body}, ${input.originalMediaConfirmed},
          ${input.publicArchive ?? false}, ${input.category ?? 'news'})
      `;
      for (const [index, token] of input.mediaTokens.entries()) {
        await sql`insert into local_news_revision_media (news_id, revision, upload_id, sort_order)
          values (${news.id}, ${news.current_revision}, ${token}, ${index})`;
      }
      await sql`update post_media_uploads set status = 'attached', attached_at = coalesce(attached_at, now())
        where id in ${sql(input.mediaTokens)}`;
      await sql`update local_news set current_revision = ${news.current_revision}, status = 'pending',
        reason = null, updated_at = now() where id = ${news.id}`;
      const [reporter] = await sql<{ status: string }[]>`select status from local_reporters
        where user_id = ${scope.userId} and province_id = ${news.province_id}`;
      if (reporter?.status === 'active') {
        await this.publish(sql, news);
        await this.record(sql, scope, news, 'reporter_publish', null);
        await this.notify(
          sql,
          news,
          'Haberin yayımlandı',
          'Muhabir yetkinle haberin ilindeki ana akışta yayımlandı.',
        );
      } else {
        await this.record(sql, scope, news, publicId ? 'revision_submitted' : 'submitted', null);
        await this.notify(
          sql,
          news,
          'Haberin incelemeye alındı',
          'Haberin yönetici onayından sonra ilindeki ana akışta yayımlanacak.',
        );
      }
      return news.public_id;
    });
  }

  async decide(scope: ViewerScope, publicId: string, input: NewsDecision): Promise<void> {
    const candidate = await this.find(publicId);
    await this.database.sql.begin(async (sql) => {
      await this.lockUser(sql, candidate.author_user_id);
      const news = await this.lockNews(sql, publicId);
      const authorRemoval = input.decision === 'remove' && scope.userId === news.author_user_id;
      const ownApproval =
        input.decision === 'approve' && canApproveOwnNews(scope, news.author_user_id);
      if (!authorRemoval) {
        if (!ownApproval && !canReviewNews(scope, this.policyRow(news)))
          throw newsError('NEWS_REVIEW_FORBIDDEN', 403);
        await this.assertActiveAdmin(sql, scope);
      }
      if (news.current_revision !== input.expectedRevision)
        throw newsError('NEWS_REVISION_CONFLICT', 409);
      if (news.status === 'removed') throw newsError('NEWS_REMOVED', 409);
      if (input.decision !== 'remove' && news.status !== 'pending')
        throw newsError('NEWS_NOT_PENDING', 409);
      if (input.decision === 'approve') {
        await this.assertAuthorAllowed(sql, news.author_user_id);
        await this.publish(sql, news);
        await sql`update local_news set first_approved_at = coalesce(first_approved_at, now()) where id = ${news.id}`;
        const [count] = await sql<{ count: number }[]>`select count(*)::int from local_news
          where author_user_id = ${news.author_user_id} and province_id = ${news.province_id} and first_approved_at is not null`;
        if ((count?.count ?? 0) >= REPORTER_THRESHOLD) {
          const granted = await sql`insert into local_reporters (user_id, province_id, status)
            values (${news.author_user_id}, ${news.province_id}, 'active')
            on conflict (user_id, province_id) do nothing returning user_id`;
          if (granted.length) {
            await this.record(sql, scope, news, 'reporter_granted', '10 farklı haber onayı');
            await this.notify(
              sql,
              news,
              'Muhabir rozeti kazandın',
              'Bu ilde 10 haberin onaylandı. Artık haberlerini yönetici ön onayı olmadan yayımlayabilirsin.',
            );
          }
        }
      } else if (input.decision === 'remove') {
        await sql`update local_news set status = 'removed', reason = ${input.reason}, updated_at = now() where id = ${news.id}`;
        if (news.post_id)
          await sql`update posts set status = 'deleted', deleted_at = now(), updated_at = now() where id = ${news.post_id}`;
      } else {
        const status = input.decision === 'reject' ? 'rejected' : 'changes_requested';
        await sql`update local_news set status = ${status}, reason = ${input.reason}, updated_at = now() where id = ${news.id}`;
      }
      await this.record(sql, scope, news, input.decision, input.reason);
      const subjects = {
        approve: 'Haberin onaylandı',
        reject: 'Haberin onaylanmadı',
        request_changes: 'Haberinde düzeltme istendi',
        remove: 'Haberin yayından kaldırıldı',
      };
      await this.notify(sql, news, subjects[input.decision], input.reason, scope.userId);
    });
  }

  async setReporter(
    scope: ViewerScope,
    userId: string,
    provinceId: string,
    input: ReporterDecision,
  ) {
    if (scope.platformRole !== 'super_admin') throw newsError('NEWS_SUPER_ADMIN_REQUIRED', 403);
    await this.database.sql.begin(async (sql) => {
      await this.lockUser(sql, userId);
      await this.assertActiveAdmin(sql, scope);
      const [reporter] =
        await sql`select status from local_reporters where user_id = ${userId} and province_id = ${provinceId} for update`;
      if (!reporter) throw newsError('NEWS_REPORTER_NOT_FOUND', 404);
      const status = input.action === 'revoke' ? 'revoked' : 'active';
      if (reporter.status === status) throw newsError('NEWS_REPORTER_STATUS_CONFLICT', 409);
      await sql`update local_reporters set status = ${status}, updated_at = now() where user_id = ${userId} and province_id = ${provinceId}`;
      await sql`insert into local_news_history (actor_user_id, target_user_id, province_id, action, reason)
        values (${scope.userId}, ${userId}, ${provinceId}, ${`reporter_${input.action}`}, ${input.reason})`;
      await sql`insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, ${`news.reporter_${input.action}`}, 'user', ${userId},
          ${JSON.stringify({ provinceId, reason: input.reason })}::jsonb, ${auditScopeColumns(sql, scope.userId)})`;
      await createSystemMessageInTransaction(sql, {
        recipientUserId: userId,
        actorUserId: scope.userId,
        templateKey: 'custom',
        subject:
          status === 'revoked' ? 'Muhabir yetkin geri alındı' : 'Muhabir yetkin yeniden etkin',
        body: input.reason,
        ctaPath: '/profil#news-composer',
        ctaLabel: 'Haberlerim',
      });
    });
  }

  async reporters(scope: ViewerScope, query: ReporterListQuery) {
    if (scope.platformRole !== 'super_admin') throw newsError('NEWS_SUPER_ADMIN_REQUIRED', 403);
    const rows = await this.database
      .sql`select r.user_id as "userId", r.province_id as "provinceId",
      up.username, p.name as "provinceName", r.status from local_reporters r
      join user_profiles up on up.user_id = r.user_id join provinces p on p.id = r.province_id
      where ${query.search} = '' or strpos(lower(up.username), lower(${query.search})) > 0
        or strpos(lower(p.name), lower(${query.search})) > 0
      order by r.updated_at desc, r.user_id, r.province_id limit ${query.limit + 1} offset ${query.offset}`;
    return {
      reporters: rows.slice(0, query.limit),
      nextOffset: rows.length > query.limit ? query.offset + query.limit : null,
    };
  }

  async pendingCount(scope: ViewerScope) {
    const sql = this.database.sql;
    const filter = this.reviewScope(scope);
    const [row] = await sql<{ pending: number }[]>`select count(*)::int as pending
      from local_news n where n.status='pending' and (${filter})`;
    return { pending: row!.pending };
  }

  async list(scope: ViewerScope, query: NewsListQuery, review = false) {
    const sql = this.database.sql;
    if (review && scope.platformRole === 'standard_user')
      throw newsError('NEWS_REVIEW_FORBIDDEN', 403);
    const filter = review ? this.reviewScope(scope) : sql`n.author_user_id = ${scope.userId}`;
    const rows = await sql<
      { public_id: string }[]
    >`select n.public_id from local_news n where ${filter}
      and (${query.status ?? null}::text is null or n.status = ${query.status ?? null})
      and (${query.cursor ?? null}::uuid is null or (n.created_at, n.public_id) < (
        select c.created_at, c.public_id from local_news c where c.public_id = ${query.cursor ?? null}::uuid
      )) order by n.created_at desc, n.public_id desc limit ${query.limit + 1}`;
    const page = rows.slice(0, query.limit);
    return {
      items: (await this.hydrate(page.map((r) => r.public_id))).map((item) => {
        if (!review) return item;
        const approvalOnly =
          item.status === 'pending' && canApproveOwnNews(scope, item.authorUserId);
        return {
          ...item,
          reviewable: item.authorUserId !== scope.userId || approvalOnly,
          approvalOnly,
        };
      }),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async detail(scope: ViewerScope, publicId: string): Promise<NewsItem> {
    const news = await this.find(publicId);
    this.assertRead(scope, news);
    const [item] = await this.hydrate([publicId]);
    if (!item) throw newsError('NEWS_NOT_FOUND', 404);
    return item;
  }

  private async hydrate(publicIds: string[]): Promise<NewsItem[]> {
    if (!publicIds.length) return [];
    const sql = this.database.sql;
    const rows = await sql<
      NewsItem[]
    >`select n.public_id as "publicId", po.public_id as "postPublicId",
      n.author_user_id as "authorUserId", up.username, n.province_id as "provinceId", p.name as "provinceName",
      d.name as "districtName", n.status, n.current_revision as revision, r.title, r.body, n.reason,
      n.created_at as "createdAt", n.published_revision as "publishedRevision",
      r.public_archive as "publicArchive", r.category
      from local_news n join local_news_revisions r on r.news_id = n.id and r.revision = n.current_revision
      join user_profiles up on up.user_id = n.author_user_id join provinces p on p.id = n.province_id
      join districts d on d.id = n.district_id left join posts po on po.id = n.post_id where n.public_id in ${sql(publicIds)}`;
    const media = await sql<
      { publicId: string; token: string; mediaType: 'image' | 'video'; hasAudio: boolean | null }[]
    >`
      select n.public_id as "publicId", u.id as token, u.media_type as "mediaType", u.has_audio as "hasAudio"
      from local_news_revision_media m join post_media_uploads u on u.id = m.upload_id
      join local_news n on n.id = m.news_id and n.current_revision = m.revision
      where n.public_id in ${sql(publicIds)} order by m.sort_order`;
    const byId = new Map(
      rows.map((row) => [
        row.publicId,
        {
          ...row,
          createdAt: new Date(row.createdAt).toISOString(),
          media: media
            .filter((m) => m.publicId === row.publicId)
            .map(({ publicId, ...m }) => ({
              ...m,
              url: `/api/v1/news/${publicId}/media/${m.token}`,
            })),
        },
      ]),
    );
    return publicIds.map((id) => byId.get(id)).filter((item): item is NewsItem => !!item);
  }

  async history(scope: ViewerScope, publicId: string) {
    const news = await this.find(publicId);
    this.assertRead(scope, news);
    const events = await this.database.sql<
      {
        action: string;
        reason: string | null;
        revision: number | null;
        actorUsername: string | null;
        createdAt: Date;
      }[]
    >`select h.action, h.reason, h.revision,
      up.username as "actorUsername", h.created_at as "createdAt" from local_news_history h
      left join user_profiles up on up.user_id = h.actor_user_id where h.news_id = ${news.id}
      order by h.created_at desc, h.id desc limit 100`;
    return {
      events: events.map((e) => ({ ...e, createdAt: new Date(e.createdAt).toISOString() })),
    };
  }

  async mediaKey(scope: ViewerScope, publicId: string, token: string) {
    const news = await this.find(publicId);
    this.assertRead(scope, news);
    const [row] = await this.database.sql<{ storage_key: string }[]>`select u.storage_key
      from local_news_revision_media m join post_media_uploads u on u.id = m.upload_id
      where m.news_id = ${news.id} and m.revision = ${news.current_revision} and m.upload_id = ${token}`;
    if (!row) throw newsError('NEWS_MEDIA_NOT_FOUND', 404);
    return row.storage_key;
  }

  private async publish(sql: TransactionSql, news: NewsRow) {
    const [revision] = await sql<
      { title: string; body: string }[]
    >`select title, body from local_news_revisions
      where news_id = ${news.id} and revision = ${news.current_revision}`;
    if (!revision) throw new Error('News revision missing');
    const body = `${revision.title}\n\n${revision.body}`.trim();
    let postId = news.post_id;
    if (postId) {
      const changed =
        await sql`update posts set body = ${body}, edited_at = now(), updated_at = now()
        where id = ${postId} and status = 'published' returning id`;
      if (!changed.length) throw newsError('NEWS_POST_UNAVAILABLE', 409);
      await sql`delete from post_media where post_id = ${postId}`;
    } else {
      const [post] = await sql<
        { id: string }[]
      >`insert into posts (author_user_id, province_id, scope, visibility, body)
        values (${news.author_user_id}, ${news.province_id}, 'province', 'same_city', ${body}) returning id`;
      if (!post) throw new Error('News post insert failed');
      postId = post.id;
    }
    await sql`insert into post_media (post_id, storage_key, media_type, mime_type, width, height, size_bytes, position)
      select ${postId}, u.storage_key, u.media_type, u.mime_type, u.width, u.height, u.size_bytes, m.sort_order
      from local_news_revision_media m join post_media_uploads u on u.id = m.upload_id
      where m.news_id = ${news.id} and m.revision = ${news.current_revision}`;
    await sql`update local_news n set post_id = ${postId}, status = 'approved',
      published_revision = r.revision, reason = null, updated_at = now(),
      public_slug = case when r.public_archive then coalesce(n.public_slug, local_news_public_slug(r.title, n.public_id))
        else n.public_slug end,
      public_published_at = case when r.public_archive then coalesce(n.public_published_at, now())
        else n.public_published_at end
      from local_news_revisions r where n.id = ${news.id}
        and r.news_id = n.id and r.revision = ${news.current_revision}`;
  }

  private async record(
    sql: TransactionSql,
    scope: ViewerScope,
    news: NewsRow,
    action: string,
    reason: string | null,
  ) {
    await sql`insert into local_news_history (news_id, actor_user_id, target_user_id, province_id, action, revision, reason)
      values (${news.id}, ${scope.userId}, ${news.author_user_id}, ${news.province_id}, ${action}, ${news.current_revision}, ${reason})`;
    const ownApproval = action === 'approve' && scope.userId === news.author_user_id;
    if (ownApproval || scope.userId !== news.author_user_id || action === 'reporter_publish') {
      await sql`insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, ${ownApproval ? 'news.self_approved' : `news.${action}`}, 'news', ${news.public_id},
          ${JSON.stringify({ revision: news.current_revision, reason, provinceId: news.province_id, districtId: news.district_id })}::jsonb,
          ${auditScopeColumns(sql, scope.userId)})`;
    }
  }

  private async notify(
    sql: TransactionSql,
    news: NewsRow,
    subject: string,
    body: string,
    actorUserId?: string,
  ) {
    await createSystemMessageInTransaction(sql, {
      recipientUserId: news.author_user_id,
      templateKey: 'custom',
      subject,
      body,
      ctaPath: '/profil#news-composer',
      ctaLabel: 'Haberlerim',
      ...(actorUserId ? { actorUserId } : {}),
      metadata: { newsPublicId: news.public_id },
    });
  }

  private async assertAuthorAllowed(sql: TransactionSql, userId: string) {
    const restricted =
      await sql`select id from moderation_sanctions where target_user_id = ${userId}
      and status = 'active' and starts_at <= now() and (expires_at is null or expires_at > now())
      and (sanction_type in ('suspension','permanent_closure')
        or (sanction_type = 'temporary_restriction' and restriction_scope::text = 'posting'))`;
    if (restricted.length) throw newsError('MODERATION_SANCTION_ACTIVE', 403);
    const [user] = await sql`select status from users where id = ${userId}`;
    if (user?.status !== 'active') throw newsError('NEWS_ACCOUNT_INACTIVE', 403);
  }

  private async lockUser(sql: TransactionSql, userId: string) {
    const rows = await sql`select id from users where id = ${userId} for update`;
    if (!rows.length) throw newsError('NEWS_USER_NOT_FOUND', 404);
  }
  private async assertActiveAdmin(sql: TransactionSql, scope: ViewerScope) {
    // Lock the actual assignment, so a concurrently revoked/changed grant cannot authorize a write.
    const rows = await sql`select id from platform_role_assignments where user_id = ${scope.userId}
      and active = true and revoked_at is null and role = ${scope.platformRole}
      and province_id is not distinct from ${scope.adminProvinceId}::uuid
      and district_id is not distinct from ${scope.adminDistrictId}::uuid for share`;
    if (!rows.length) throw newsError('NEWS_REVIEW_FORBIDDEN', 403);
  }
  private async lockNews(sql: TransactionSql, publicId: string) {
    const [row] = await sql<
      NewsRow[]
    >`select * from local_news where public_id = ${publicId} for update`;
    if (!row) throw newsError('NEWS_NOT_FOUND', 404);
    return row;
  }
  private async find(publicId: string) {
    const [row] = await this.database.sql<
      NewsRow[]
    >`select * from local_news where public_id = ${publicId}`;
    if (!row) throw newsError('NEWS_NOT_FOUND', 404);
    return row;
  }
  private policyRow(news: NewsRow) {
    return {
      authorUserId: news.author_user_id,
      provinceId: news.province_id,
      districtId: news.district_id,
    };
  }
  private assertRead(scope: ViewerScope, news: NewsRow) {
    if (scope.userId !== news.author_user_id && !canReviewNews(scope, this.policyRow(news)))
      throw newsError('NEWS_NOT_FOUND', 404);
  }
  private reviewScope(scope: ViewerScope) {
    const sql = this.database.sql;
    // Scoped authors can see the status of their own submissions. Decision permissions are rechecked under lock.
    if (scope.platformRole === 'super_admin') return sql`true`;
    if (scope.platformRole === 'province_admin' && scope.adminProvinceId)
      return sql`n.province_id = ${scope.adminProvinceId}`;
    if (scope.platformRole === 'district_admin' && scope.adminProvinceId && scope.adminDistrictId)
      return sql`n.province_id = ${scope.adminProvinceId} and n.district_id = ${scope.adminDistrictId}`;
    throw newsError('NEWS_REVIEW_FORBIDDEN', 403);
  }
}
