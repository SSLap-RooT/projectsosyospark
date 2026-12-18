import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { CreateReview, Review, ReviewInput, ReviewsQuery } from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { reviewEligibility, type ReviewContext } from './reviews.policy.js';

type Query = DatabaseClient['sql'] | TransactionSql;
function fail(code: string, status = 403): never {
  throw new HttpException({ code, message: code }, status);
}
type ReviewRow = {
  public_id: string;
  user_id: string;
  target: 'event' | 'business';
  rating: number;
  body: string;
  username: string;
  first_name: string;
  last_name: string;
  hide_last_name: boolean;
  event_slug: string;
  event_title: string;
  business_public_id: string | null;
  business_slug: string | null;
  business_name: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

@Injectable()
export class ReviewsRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  private eventScope(scope: ViewerScope) {
    return this.database
      .sql`e.province_id = ${scope.provinceId} and (e.scope = 'province' or e.district_id = ${scope.districtId})`;
  }

  private async context(
    scope: ViewerScope,
    slug: string,
    sql: Query,
    lock = false,
  ): Promise<ReviewContext> {
    // Serialize changes with the event and participation/check-in rows. A role never replaces attendance.
    const [event] = await sql<ReviewContext[]>`
      select e.id as "eventId", e.slug, e.title, e.status, e.ends_at as "endsAt",
        e.province_id as "provinceId", e.district_id as "districtId", e.scope
      from events e where e.slug = ${slug} and ${this.eventScope(scope)}
        and e.status in ('published', 'completed') ${lock ? sql`for update of e` : sql``}`;
    if (!event) fail('REVIEW_EVENT_NOT_FOUND', 404);
    const [attendance] = await sql<
      (Pick<
        ReviewContext,
        | 'participationId'
        | 'participationStatus'
        | 'attendanceLevel'
        | 'verificationSource'
        | 'assignmentId'
      > & { checkedInAt: Date | string })[]
    >`
      select p.id as "participationId", p.status as "participationStatus", ci.attendance_level as "attendanceLevel",
        ci.verification_source as "verificationSource", ci.official_host_assignment_id as "assignmentId", ci.checked_in_at as "checkedInAt"
      from event_participations p join event_check_ins ci on ci.participation_id = p.id and ci.event_id = p.event_id
      where p.event_id = ${event.eventId} and p.user_id = ${scope.userId}
        and p.status in ('confirmed', 'checked_in')
      order by ci.checked_in_at desc, p.id desc limit 1 ${lock ? sql`for share of p, ci` : sql``}`;
    const [host] = await sql<
      Pick<
        ReviewContext,
        'businessProfileId' | 'businessPublicId' | 'businessSlug' | 'businessName' | 'assignmentId'
      >[]
    >`
      select op.id as "businessProfileId", op.public_id as "businessPublicId", op.slug as "businessSlug",
        op.display_name as "businessName", ha.id as "assignmentId"
      from event_host_assignments ha join organization_profiles op on op.id = ha.organization_profile_id
      join organizations o on o.id = op.organization_id
      where ha.event_id = ${event.eventId} and o.type = 'business' and o.status = 'active' and op.status = 'active'
        and ((${attendance?.assignmentId ?? null}::uuid is not null and ha.id = ${attendance?.assignmentId ?? null}::uuid)
          or (${attendance?.assignmentId ?? null}::uuid is null and ha.status = 'active'
            and (${attendance?.checkedInAt ? new Date(attendance.checkedInAt).toISOString() : null}::timestamptz is null
              or ha.assigned_at <= ${attendance?.checkedInAt ? new Date(attendance.checkedInAt).toISOString() : null}::timestamptz)))
      limit 1 ${lock ? sql`for share of ha, op, o` : sql``}`;
    return {
      ...event,
      participationId: attendance?.participationId ?? null,
      participationStatus: attendance?.participationStatus ?? null,
      attendanceLevel: attendance?.attendanceLevel ?? null,
      verificationSource: attendance?.verificationSource ?? null,
      businessProfileId: host?.businessProfileId ?? null,
      assignmentId: host?.assignmentId ?? null,
      businessPublicId: host?.businessPublicId ?? null,
      businessSlug: host?.businessSlug ?? null,
      businessName: host?.businessName ?? null,
    };
  }

  private business(context: ReviewContext) {
    return context.businessPublicId && context.businessSlug && context.businessName
      ? {
          publicId: context.businessPublicId,
          slug: context.businessSlug,
          name: context.businessName,
        }
      : null;
  }

  private select(sql: Query) {
    return sql`select r.public_id, r.user_id, r.target, r.rating, r.body, r.created_at, r.updated_at,
      up.username, up.first_name, up.last_name, up.hide_last_name,
      e.slug as event_slug, e.title as event_title, op.public_id as business_public_id,
      op.slug as business_slug, op.display_name as business_name
      from event_reviews r join events e on e.id = r.event_id
      join users u on u.id = r.user_id join user_profiles up on up.user_id = u.id
      left join organization_profiles op on op.id = r.organization_profile_id`;
  }

  private visible(scope: ViewerScope) {
    return this.database.sql`r.status = 'published' and u.status = 'active'
      and e.status in ('published', 'completed') and e.ends_at <= now()
      and not exists (select 1 from user_blocks b where
        (b.blocker_user_id = ${scope.userId} and b.blocked_user_id = r.user_id)
        or (b.blocker_user_id = r.user_id and b.blocked_user_id = ${scope.userId}))`;
  }

  private dto(row: ReviewRow, scope: ViewerScope): Review {
    return {
      publicId: row.public_id,
      target: row.target,
      rating: row.rating,
      body: row.body,
      author: {
        username: row.username,
        displayName: row.hide_last_name
          ? row.first_name
          : `${row.first_name} ${row.last_name}`.trim(),
      },
      event: { slug: row.event_slug, title: row.event_title },
      business:
        row.business_public_id && row.business_slug && row.business_name
          ? { publicId: row.business_public_id, slug: row.business_slug, name: row.business_name }
          : null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      viewerCanEdit: row.user_id === scope.userId,
      viewerCanDelete: row.user_id === scope.userId,
      viewerCanReport: row.user_id !== scope.userId,
    };
  }

  private async page(
    scope: ViewerScope,
    query: ReviewsQuery,
    filter: ReturnType<DatabaseClient['sql']>,
  ) {
    const sql = this.database.sql;
    const rows = await sql<
      ReviewRow[]
    >`${this.select(sql)} where ${filter} and ${this.visible(scope)}
      and (${query.cursor ?? null}::uuid is null or (r.created_at, r.public_id) <
        (select c.created_at, c.public_id from event_reviews c where c.public_id = ${query.cursor ?? null}::uuid))
      order by r.created_at desc, r.public_id desc limit ${query.limit + 1}`;
    const [summary] = await sql<{ count: number; average: number }[]>`
      select count(*)::int as count, coalesce(round(avg(r.rating), 2), 0)::float8 as average
      from event_reviews r join users u on u.id = r.user_id join events e on e.id = r.event_id
      where ${filter} and ${this.visible(scope)}`;
    const reviews = rows.slice(0, query.limit).map((row) => this.dto(row, scope));
    return {
      reviews,
      summary: summary ?? { count: 0, average: 0 },
      nextCursor: rows.length > query.limit ? (reviews.at(-1)?.publicId ?? null) : null,
    };
  }

  async event(scope: ViewerScope, slug: string, query: ReviewsQuery) {
    const sql = this.database.sql;
    const context = await this.context(scope, slug, sql);
    const own = await sql<ReviewRow[]>`${this.select(sql)} where r.event_id = ${context.eventId}
      and r.user_id = ${scope.userId} and r.status = 'published'`;
    const eligibility = reviewEligibility(context, new Date());
    const removed = await sql<{ target: 'event' | 'business' }[]>`select target from event_reviews
      where event_id = ${context.eventId} and user_id = ${scope.userId} and status = 'removed'`;
    if (removed.some((r) => r.target === 'event')) eligibility.canReviewEvent = false;
    if (removed.some((r) => r.target === 'business')) eligibility.canReviewBusiness = false;
    return {
      ...(await this.page(
        scope,
        query,
        sql`r.event_id = ${context.eventId} and r.target = 'event'`,
      )),
      eligibility,
      business: this.business(context),
      ownReviews: {
        event: own.find((r) => r.target === 'event')
          ? this.dto(
              own.find((r) => r.target === 'event')!,
              scope,
            )
          : null,
        business: own.find((r) => r.target === 'business')
          ? this.dto(
              own.find((r) => r.target === 'business')!,
              scope,
            )
          : null,
      },
    };
  }

  async businessReviews(scope: ViewerScope, slug: string, query: ReviewsQuery) {
    const sql = this.database.sql;
    const [business] = await sql<{ id: string }[]>`select op.id from organization_profiles op
      join organizations o on o.id = op.organization_id
      where op.id = (select profile_id from organization_profile_addresses where slug = ${slug}) and op.status = 'active' and o.status = 'active' and o.type = 'business'
        and ((op.province_id = ${scope.provinceId} and op.district_id = ${scope.districtId})
          or o.owner_user_id = ${scope.userId}
          or exists (select 1 from organization_memberships om where om.organization_id = o.id
            and (om.profile_id is null or om.profile_id = op.id) and om.user_id = ${scope.userId} and om.status = 'active'))`;
    if (!business) fail('REVIEW_BUSINESS_NOT_FOUND', 404);
    const eligibleEvents = await sql<
      { slug: string; title: string; reviewPublicId: string | null }[]
    >`
      select e.slug, e.title, r.public_id as "reviewPublicId" from events e
      join event_participations p on p.event_id = e.id and p.user_id = ${scope.userId} and p.status in ('confirmed', 'checked_in')
      join event_check_ins ci on ci.participation_id = p.id and ci.event_id = e.id
        and ci.attendance_level = 'verified' and ci.verification_source::text in ('event_qr', 'event_code', 'organizer', 'ticket_scan', 'gps')
      join event_host_assignments ha on ha.event_id = e.id
        and ((ci.official_host_assignment_id is not null and ha.id = ci.official_host_assignment_id)
          or (ci.official_host_assignment_id is null and ha.status = 'active' and ha.assigned_at <= ci.checked_in_at))
      left join event_reviews r on r.event_id = e.id and r.user_id = ${scope.userId} and r.target = 'business'
      where ha.organization_profile_id = ${business.id} and e.status in ('published', 'completed') and e.ends_at <= now()
        and ${this.eventScope(scope)} and (r.id is null or r.status = 'deleted' or
          (r.status = 'published' and r.organization_profile_id = ${business.id}))
      order by e.ends_at desc, e.id desc limit 100`;
    return {
      ...(await this.page(
        scope,
        query,
        sql`r.organization_profile_id = ${business.id} and r.target = 'business'`,
      )),
      eligibleEvents: eligibleEvents.map((e) => ({ ...e, reviewPublicId: e.reviewPublicId })),
    };
  }

  async create(scope: ViewerScope, slug: string, input: CreateReview) {
    return this.database.sql.begin(async (sql) => {
      const context = await this.context(scope, slug, sql, true);
      const eligibility = reviewEligibility(context, new Date());
      if (!eligibility.canReviewEvent) fail(`REVIEW_${eligibility.reason.toUpperCase()}`);
      if (input.target === 'business' && !eligibility.canReviewBusiness)
        fail('REVIEW_BUSINESS_UNAVAILABLE');
      const [existing] = await sql<
        { public_id: string; status: string }[]
      >`select public_id, status from event_reviews
        where event_id = ${context.eventId} and user_id = ${scope.userId} and target = ${input.target} for update`;
      if (existing?.status === 'removed') fail('REVIEW_REMOVED');
      if (existing?.status === 'published') fail('REVIEW_ALREADY_EXISTS', 409);
      const business = input.target === 'business';
      const [row] = await sql<{ public_id: string }[]>`insert into event_reviews
        (event_id, participation_id, user_id, target, organization_profile_id, official_host_assignment_id,
          province_id, district_id, scope, rating, body)
        values (${context.eventId}, ${context.participationId!}, ${scope.userId}, ${input.target},
          ${business ? context.businessProfileId : null}, ${business ? context.assignmentId : null},
          ${context.provinceId}, ${context.districtId}, ${context.scope}, ${input.rating}, ${input.body})
        on conflict (user_id, event_id, target) do update set rating = excluded.rating, body = excluded.body,
          participation_id = excluded.participation_id, organization_profile_id = excluded.organization_profile_id,
          official_host_assignment_id = excluded.official_host_assignment_id, status = 'published', deleted_at = null, updated_at = now()
          where event_reviews.status = 'deleted' returning public_id`;
      if (!row) fail('REVIEW_ALREADY_EXISTS', 409);
      return { review: await this.one(sql, scope, row.public_id) };
    });
  }

  private async one(sql: Query, scope: ViewerScope, publicId: string) {
    const [row] = await sql<ReviewRow[]>`${this.select(sql)} where r.public_id = ${publicId}`;
    if (!row) fail('REVIEW_NOT_FOUND', 404);
    return this.dto(row, scope);
  }

  async update(scope: ViewerScope, publicId: string, input: ReviewInput) {
    const sql = this.database.sql;
    const [row] = await sql<
      { public_id: string }[]
    >`update event_reviews set rating = ${input.rating}, body = ${input.body}, updated_at = now()
      where public_id = ${publicId} and user_id = ${scope.userId} and status = 'published' returning public_id`;
    if (!row) fail('REVIEW_NOT_FOUND', 404);
    return { review: await this.one(sql, scope, row.public_id) };
  }

  async delete(scope: ViewerScope, publicId: string) {
    const [row] = await this.database.sql<
      { id: string }[]
    >`update event_reviews set status = 'deleted', deleted_at = now(), updated_at = now()
      where public_id = ${publicId} and user_id = ${scope.userId} and status = 'published' returning id`;
    if (!row) fail('REVIEW_NOT_FOUND', 404);
    return { ok: true };
  }
}
