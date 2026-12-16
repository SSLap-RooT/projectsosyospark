import { HttpException, Inject, Injectable, type HttpStatus } from '@nestjs/common';
import type {
  HideRecommendationRequest,
  RecommendationItem,
  RecommendationSurface,
  RecommendationsQuery,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { SurveyService } from '../survey/survey.service.js';
import {
  GROUP_CATEGORY_INTERESTS,
  behaviorSignal,
  combineRecommendationScore,
  freshnessSignal,
  geographySignal,
  interestOverlap,
  socialSignal,
} from './scoring.js';

type EventCandidate = {
  interest_match: boolean;
  public_id: string;
  slug: string;
  title: string;
  category_slug: string;
  province_id: string;
  district_id: string | null;
  starts_at: Date | string;
  confirmed_count: number;
  friend_count: number;
  similar_joins: number;
  similar_verified: number;
  similar_self_present: number;
};

type GroupCandidate = {
  interest_match: boolean;
  public_id: string;
  slug: string;
  name: string;
  has_avatar: boolean;
  category_slug: string;
  province_id: string;
  district_id: string | null;
  member_count: number;
  friend_count: number;
};

type PersonCandidate = {
  public_id: string;
  username: string;
  display_name: string;
  district_id: string | null;
  mutual_friends: number;
};

type BusinessCandidate = {
  public_id: string;
  slug: string;
  display_name: string;
  district_id: string | null;
  follower_count: number;
};

type CampaignCandidate = {
  public_id: string;
  title: string;
  category: string;
  district_id: string | null;
};

@Injectable()
export class RecommendationsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(SurveyService) private readonly survey: SurveyService,
  ) {}

  async list(
    scope: ViewerScope,
    query: RecommendationsQuery,
  ): Promise<{ items: RecommendationItem[] }> {
    const [hidden, scores] = await Promise.all([
      this.hiddenIds(scope.userId),
      this.survey.scoreMap(scope.userId),
    ]);
    const wanted = query.entityType;
    const limit = query.limit;
    const batches = await Promise.all([
      !wanted || wanted === 'event'
        ? this.events(scope, hidden, query.surface, limit)
        : Promise.resolve([]),
      !wanted || wanted === 'group' ? this.groups(scope, hidden, limit) : Promise.resolve([]),
      !wanted || wanted === 'person' ? this.people(scope, hidden, limit) : Promise.resolve([]),
      !wanted || wanted === 'business'
        ? this.businesses(scope, scores, hidden, limit)
        : Promise.resolve([]),
      !wanted || wanted === 'campaign'
        ? this.campaigns(scope, scores, hidden, limit)
        : Promise.resolve([]),
    ]);
    const items: RecommendationItem[] = batches.flat();

    items.sort((a, b) => b.score - a.score);
    return { items: items.slice(0, limit) };
  }

  async hide(scope: ViewerScope, input: HideRecommendationRequest) {
    await this.database.sql`
      insert into recommendation_feedback (user_id, entity_type, entity_public_id,reason)
      values (${scope.userId}, ${input.entityType}, ${input.entityPublicId},${input.reason ?? null})
      on conflict (user_id, entity_type, entity_public_id) do nothing
    `;
    return { ok: true as const };
  }

  private async hiddenIds(userId: string) {
    const rows = await this.database.sql<{ entity_type: string; entity_public_id: string }[]>`
      select entity_type, entity_public_id from recommendation_feedback where user_id = ${userId}
    `;
    return new Set(rows.map((row) => `${row.entity_type}:${row.entity_public_id}`));
  }

  private async events(
    scope: ViewerScope,
    hidden: Set<string>,
    surface: RecommendationSurface,
    limit: number,
  ): Promise<RecommendationItem[]> {
    const rows = await this.database.sql<EventCandidate[]>`
      select e.public_id, e.slug, e.title, ec.slug as category_slug, e.province_id, e.district_id, e.starts_at,
        viewer_matches_event_interests(${scope.userId}, e.id) as interest_match,
        e.confirmed_count,
        (
          select count(*)::int from event_participations ep
          join friendships f on
            ((f.user_low_id = ${scope.userId} and f.user_high_id = ep.user_id)
              or (f.user_high_id = ${scope.userId} and f.user_low_id = ep.user_id))
          where ep.event_id = e.id and ep.status in ('confirmed', 'checked_in')
        ) as friend_count,
        (
          select count(*)::int from event_participations ep
          join events other on other.id = ep.event_id
          where ep.user_id = ${scope.userId} and ep.status in ('confirmed', 'checked_in', 'waitlisted')
            and other.category_id = e.category_id and other.id <> e.id
        ) as similar_joins,
        (
          select count(*)::int from event_check_ins ci
          join event_participations ep on ep.id = ci.participation_id
          join events other on other.id = ci.event_id
          where ep.user_id = ${scope.userId} and other.category_id = e.category_id
            and ci.attendance_level = 'verified'
        ) as similar_verified,
        (
          select count(*)::int from event_check_ins ci
          join event_participations ep on ep.id = ci.participation_id
          join events other on other.id = ci.event_id
          where ep.user_id = ${scope.userId} and other.category_id = e.category_id
            and ci.attendance_level = 'self_present'
        ) as similar_self_present
      from events e
      join event_categories ec on ec.id = e.category_id
      where e.status = 'published'
        and e.province_id = ${scope.provinceId}
        and (e.scope = 'province' or (e.scope = 'district' and e.district_id = ${scope.districtId}))
        and e.starts_at > now()
        and not exists (select 1 from recommendation_feedback feedback where feedback.user_id = ${scope.userId} and feedback.entity_type = 'event' and feedback.entity_public_id = e.public_id)
and not exists (select 1 from member_plan_preferences prefs where prefs.user_id=${scope.userId}
 and ((prefs.weekday<>0 and prefs.weekday<>extract(isodow from e.starts_at at time zone 'Europe/Istanbul'))
 or (prefs.period<>'all' and prefs.period<>case when extract(hour from e.starts_at at time zone 'Europe/Istanbul')<12 then 'morning' when extract(hour from e.starts_at at time zone 'Europe/Istanbul')<18 then 'afternoon' else 'evening' end)))
      order by interest_match desc, e.starts_at asc
      limit 40
    `;
    return rows
      .filter((row) => !hidden.has(`event:${row.public_id}`))
      .filter(
        (row, _index, candidates) =>
          !candidates.some((candidate) => candidate.interest_match) || row.interest_match,
      )
      .map((row) => {
        const interest = row.interest_match ? 1 : 0;
        const sameDistrict = row.district_id === scope.districtId;
        const signals = {
          interest,
          geography: geographySignal(sameDistrict, true),
          social: socialSignal(row.friend_count),
          freshness: freshnessSignal(hoursUntil(row.starts_at)),
          behavior: behaviorSignal(
            row.similar_verified,
            row.similar_self_present,
            row.similar_joins,
          ),
        };
        const reasons = reasonsFrom({
          interest,
          friendCount: row.friend_count,
          similar: row.similar_verified + row.similar_self_present + row.similar_joins,
          localPopular: sameDistrict && row.confirmed_count >= 3,
          geography: sameDistrict,
        });
        return {
          entityType: 'event' as const,
          publicId: row.public_id,
          slug: row.slug,
          title: row.title,
          subtitle: null,
          score: combineRecommendationScore(signals),
          reasons: surface === 'rail' ? reasons.slice(0, 1) : reasons,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private async groups(
    scope: ViewerScope,
    hidden: Set<string>,
    limit: number,
  ): Promise<RecommendationItem[]> {
    const rows = await this.database.sql<GroupCandidate[]>`
      select g.public_id, g.slug, g.name, g.avatar_key is not null as has_avatar,
        viewer_matches_group_interests(${scope.userId}, g.id) as interest_match,
        gc.slug as category_slug, g.province_id, g.district_id, g.member_count,
        (
          select count(*)::int from group_memberships gm
          join friendships f on
            ((f.user_low_id = ${scope.userId} and f.user_high_id = gm.user_id)
              or (f.user_high_id = ${scope.userId} and f.user_low_id = gm.user_id))
          where gm.group_id = g.id and gm.status = 'active'
        ) as friend_count
      from groups g
      join group_categories gc on gc.id = g.category_id
      where g.status = 'active'
        and g.province_id = ${scope.provinceId}
        and (g.scope = 'province' or (g.scope = 'district' and g.district_id = ${scope.districtId}))
        and not exists (
          select 1 from group_memberships mine
          where mine.group_id = g.id and mine.user_id = ${scope.userId} and mine.status = 'active'
        )
        and not exists (select 1 from recommendation_feedback feedback where feedback.user_id = ${scope.userId} and feedback.entity_type = 'group' and feedback.entity_public_id = g.public_id)
      order by interest_match desc, g.member_count desc
      limit 30
    `;
    return rows
      .filter((row) => !hidden.has(`group:${row.public_id}`))
      .filter(
        (row, _index, candidates) =>
          !candidates.some((candidate) => candidate.interest_match) || row.interest_match,
      )
      .map((row) => {
        const interest = row.interest_match ? 1 : 0;
        const sameDistrict = row.district_id === scope.districtId;
        const similarGroup = interest > 0.2;
        return {
          entityType: 'group' as const,
          publicId: row.public_id,
          slug: row.slug,
          title: row.name,
          subtitle: null,
          avatarUrl: row.has_avatar ? `/api/v1/groups/${row.slug}/avatar` : null,
          score: combineRecommendationScore({
            interest,
            geography: geographySignal(sameDistrict, true),
            social: socialSignal(row.friend_count),
            freshness: 0.4,
            behavior: 0,
          }),
          reasons: reasonsFrom({
            interest,
            friendCount: row.friend_count,
            similarGroup,
            geography: sameDistrict,
          }),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private async people(
    scope: ViewerScope,
    hidden: Set<string>,
    limit: number,
  ): Promise<RecommendationItem[]> {
    const rows = await this.database.sql<PersonCandidate[]>`
      select u.id as public_id, p.username,
        trim(p.first_name || ' ' || case when p.hide_last_name then '' else p.last_name end) as display_name,
        ul.district_id,
        0 as mutual_friends
      from users u
      join user_profiles p on p.user_id = u.id
      join user_locations ul on ul.user_id = u.id and ul.is_active = true
      where u.status = 'active'
        and u.account_kind = 'member'
        and u.id <> ${scope.userId}
        and ul.province_id = ${scope.provinceId}
        and ul.district_id = ${scope.districtId}
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${scope.userId} and b.blocked_user_id = u.id)
             or (b.blocker_user_id = u.id and b.blocked_user_id = ${scope.userId})
        )
        and not exists (
          select 1 from friendships f
          where (f.user_low_id = ${scope.userId} and f.user_high_id = u.id)
             or (f.user_high_id = ${scope.userId} and f.user_low_id = u.id)
        )
      order by p.created_at desc
      limit 30
    `;
    return rows
      .filter((row) => !hidden.has(`person:${row.public_id}`))
      .map((row) => ({
        entityType: 'person' as const,
        publicId: row.public_id,
        slug: row.username,
        title: row.display_name.trim(),
        subtitle: `@${row.username}`,
        score: combineRecommendationScore({
          interest: 0,
          geography: 1,
          social: socialSignal(row.mutual_friends),
          freshness: 0.4,
          behavior: 0,
        }),
        reasons: reasonsFrom({ geography: true, friendCount: row.mutual_friends }),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private async businesses(
    scope: ViewerScope,
    scores: Map<string, number>,
    hidden: Set<string>,
    limit: number,
  ): Promise<RecommendationItem[]> {
    const rows = await this.database.sql<BusinessCandidate[]>`
      select op.public_id, op.slug, op.display_name, op.district_id, op.follower_count
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      where op.status = 'active' and o.type = 'business'
        and op.province_id = ${scope.provinceId}
        and (op.district_id is null or op.district_id = ${scope.districtId})
        and not exists (
          select 1 from organization_follows f
          where f.organization_profile_id = op.id and f.user_id = ${scope.userId}
        )
      order by op.follower_count desc
      limit 20
    `;
    const foodScore = scores.get('food') ?? scores.get('coffee') ?? 0;
    return rows
      .filter((row) => !hidden.has(`business:${row.public_id}`))
      .map((row) => {
        const sameDistrict = row.district_id === scope.districtId;
        return {
          entityType: 'business' as const,
          publicId: row.public_id,
          slug: row.slug,
          title: row.display_name,
          subtitle: null,
          score: combineRecommendationScore({
            interest: Math.max(-1, Math.min(1, foodScore / 1000)),
            geography: geographySignal(sameDistrict, true),
            social: 0,
            freshness: 0.35,
            behavior: 0,
          }),
          reasons: reasonsFrom({
            geography: sameDistrict,
            interest: foodScore / 1000,
            interestName: foodScore > 200 ? 'Yemek' : null,
          }),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private async campaigns(
    scope: ViewerScope,
    scores: Map<string, number>,
    hidden: Set<string>,
    limit: number,
  ): Promise<RecommendationItem[]> {
    const rows = await this.database.sql<CampaignCandidate[]>`
      select pc.public_id, pc.title, pc.category::text as category, pc.district_id
      from promo_campaigns pc
      where pc.status in ('approved', 'active')
        and pc.province_id = ${scope.provinceId}
        and (pc.district_id is null or pc.district_id = ${scope.districtId})
        and pc.starts_at <= now() and pc.ends_at > now()
      order by pc.starts_at desc
      limit 20
    `;
    return rows
      .filter((row) => !hidden.has(`campaign:${row.public_id}`))
      .map((row) => {
        const slugs = GROUP_CATEGORY_INTERESTS[row.category] ?? [row.category];
        const interest = interestOverlap(scores, slugs);
        return {
          entityType: 'campaign' as const,
          publicId: row.public_id,
          slug: null,
          title: row.title,
          subtitle: null,
          score: combineRecommendationScore({
            interest,
            geography: geographySignal(row.district_id === scope.districtId, true),
            social: 0,
            freshness: 0.5,
            behavior: 0,
          }),
          reasons: reasonsFrom({
            interest,
            interestName: topInterestName(scores, slugs),
            geography: row.district_id === scope.districtId,
          }),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }
}

function hoursUntil(value: Date | string): number {
  const start = typeof value === 'string' ? new Date(value).getTime() : value.getTime();
  return (start - Date.now()) / 36e5;
}

function topInterestName(scores: Map<string, number>, slugs: string[]): string | null {
  let best: { slug: string; score: number } | null = null;
  for (const slug of slugs) {
    const score = scores.get(slug) ?? 0;
    if (!best || score > best.score) best = { slug, score };
  }
  if (!best || best.score <= 200) return null;
  return best.slug;
}

function reasonsFrom(input: {
  interest?: number;
  interestName?: string | null;
  friendCount?: number;
  similar?: number;
  similarGroup?: boolean;
  localPopular?: boolean;
  geography?: boolean;
}) {
  const reasons: { code: RecommendationItem['reasons'][number]['code']; label: string }[] = [];
  if ((input.interest ?? 0) > 0.25) {
    reasons.push({
      code: 'interest',
      label: input.interestName
        ? `${labelForSlug(input.interestName)} ile ilgilendiğin için`
        : 'Seçtiğin ilgi alanlarıyla eşleşiyor',
    });
  }
  if ((input.friendCount ?? 0) >= 2) {
    reasons.push({
      code: 'friends_joining',
      label: `${input.friendCount} arkadaşın katılıyor`,
    });
  }
  if ((input.similar ?? 0) >= 1) {
    reasons.push({
      code: 'similar_participation',
      label: 'Daha önce benzer etkinliklere katıldın',
    });
  }
  if (input.localPopular) {
    reasons.push({ code: 'local_popular', label: 'İlçende popüler' });
  }
  if (input.similarGroup) {
    reasons.push({ code: 'similar_group', label: 'Üyesi olduğun gruba benzer' });
  }
  if (reasons.length === 0 && input.geography) {
    reasons.push({ code: 'geography', label: 'İlçendeki keşif' });
  }
  return reasons;
}

function labelForSlug(slug: string) {
  const labels: Record<string, string> = {
    technology: 'Teknoloji',
    football: 'Futbol',
    'live-music': 'Canlı müzik',
    concerts: 'Konser',
    nature: 'Doğa',
    coffee: 'Kahve',
    food: 'Yemek',
    cinema: 'Sinema',
    arts: 'Sanat',
    games: 'Oyun',
    community: 'Topluluk',
    'local-events': 'Yerel etkinlik',
    hiking: 'Doğa yürüyüşü',
    'outdoor-sports': 'Spor',
    'meeting-people': 'Sosyal ortam',
  };
  return labels[slug] ?? slug;
}

export function recommendationError(code: string, status: HttpStatus, message: string) {
  return new HttpException({ code, message }, status);
}
