import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import type {
  AuthDiscoveryQuery,
  AuthDiscoveryResponse,
  PublicHomeItem,
  PublicHomeResponse,
  PublicCity,
  PublicCityListResponse,
  PublicCityResponse,
  PublicDistrict,
  PublicDistrictListResponse,
  PublicDistrictResponse,
  PublicListQuery,
  PublicListResponse,
  PublicPostPreview,
  PublicProfilePreview,
} from '@sosyospark/contracts';
import { DATABASE_CLIENT } from '../tokens.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { BadgesService } from '../badges/badges.service.js';
import { normalizeUsername } from '../auth/lib/normalize-username.js';

export interface PublicEventPreview {
  publicId: string;
  slug: string;
  title: string;
  description: string;
  categorySlug: string;
  categoryNameKey: string;
  organizerType: string;
  organizerDisplayName: string;
  organizerGroupSlug: string | null;
  organizerUsername: string | null;
  scope: string;
  eventType: string;
  attendanceMode: string;
  status: string;
  provinceId: string;
  districtId: string | null;
  provinceName: string;
  districtName: string | null;
  provinceSlug: string;
  districtSlug: string | null;
  capacity: number;
  confirmedCount: number;
  waitlistCount: number;
  remainingCapacity: number;
  startsAt: string;
  endsAt: string;
  registrationDeadline: string;
  venueName: string | null;
  addressText: string | null;
  mapsUrl: string | null;
  summary: string | null;
  agendaText: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactUrl: string | null;
  coverUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface PublicGroupPreview {
  publicId: string;
  slug: string;
  name: string;
  description: string;
  categorySlug: string;
  categoryNameKey: string;
  scope: string;
  provinceName: string;
  districtName: string | null;
  memberCount: number;
  postCount: number;
  avatarUrl: string | null;
  coverUrl: string | null;
  createdAt: string;
}

export interface PublicOrganizationPreview {
  publicId: string;
  organizationPublicId: string;
  slug: string;
  type: string;
  displayName: string;
  description: string | null;
  addressText: string | null;
  publicPhone: string | null;
  publicEmail: string | null;
  websiteUrl: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  verified: boolean;
  provinceName: string;
  provinceSlug: string;
  districtName: string;
  districtSlug: string;
  followerCount: number;
}

export interface PublicCampaignPreview {
  publicId: string;
  organizationSlug: string;
  organizationName: string;
  organizationLogoUrl: string | null;
  title: string;
  description: string;
  benefitText: string;
  termsText: string;
  category: string;
  status: string;
  imageUrl: string | null;
  provinceName: string;
  provinceSlug: string;
  districtName: string | null;
  districtSlug: string | null;
  startsAt: string;
  endsAt: string;
  createdAt: string;
}

type ProfilePreviewRow = {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  bio: string | null;
  avatarKey: string | null;
  coverKey: string | null;
  friendListVisibility: 'public' | 'friends' | 'private';
  memberSince: Date | string;
  provinceSlug: string | null;
  provinceName: string | null;
  districtSlug: string | null;
  districtName: string | null;
};

type PostPreviewRow = {
  id: string;
  publicId: string;
  authorUserId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  organizationPublicId: string | null;
  organizationSlug: string | null;
  organizationName: string | null;
  organizationLogoKey: string | null;
  organizationVerified: boolean | null;
  scope: 'province' | 'district';
  visibility: 'public' | 'same_city' | 'friends';
  kind: 'standard' | 'repost' | 'poll';
  provinceName: string;
  districtName: string | null;
  body: string | null;
  publishedAt: Date | string;
  likeCount: number;
  commentCount: number;
  eventSlug: string | null;
  eventTitle: string | null;
};

type EventPreviewRow = {
  id: string;
  publicId: string;
  slug: string;
  title: string;
  description: string;
  categorySlug: string;
  categoryNameKey: string;
  organizerType: string;
  organizerUserId: string | null;
  organizerFirstName: string | null;
  organizerLastName: string | null;
  organizerHideLastName: boolean | null;
  organizerUsername: string | null;
  organizerGroupSlug: string | null;
  organizerGroupName: string | null;
  scope: string;
  eventType: string;
  attendanceMode: string;
  status: string;
  provinceId: string;
  districtId: string | null;
  provinceName: string;
  districtName: string | null;
  provinceSlug: string;
  districtSlug: string | null;
  capacity: number;
  confirmedCount: number;
  waitlistCount: number;
  startsAt: Date | string;
  endsAt: Date | string;
  registrationDeadline: Date | string;
  venueName: string | null;
  addressText: string | null;
  mapsUrl: string | null;
  summary: string | null;
  agendaText: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactUrl: string | null;
  coverKey: string | null;
  publishedAt: Date | string | null;
  createdAt: Date | string;
};

type GroupPreviewRow = {
  publicId: string;
  slug: string;
  name: string;
  description: string;
  categorySlug: string;
  categoryNameKey: string;
  scope: string;
  provinceName: string;
  districtName: string | null;
  memberCount: number;
  postCount: number;
  avatarKey: string | null;
  coverKey: string | null;
  createdAt: Date | string;
};

type OrganizationPreviewRow = {
  publicId: string;
  organizationPublicId: string;
  slug: string;
  type: string;
  displayName: string;
  description: string | null;
  addressText: string | null;
  publicPhone: string | null;
  publicEmail: string | null;
  websiteUrl: string | null;
  hasLogo: boolean;
  hasCover: boolean;
  verified: boolean;
  provinceName: string;
  provinceSlug: string;
  districtName: string;
  districtSlug: string;
  followerCount: number;
};

type CampaignPreviewRow = {
  public_id: string;
  organization_slug: string;
  organization_name: string;
  organization_logo_key: string | null;
  title: string;
  description: string;
  benefit_text: string;
  terms_text: string;
  category: string;
  status: string;
  image_storage_key: string | null;
  province_name: string;
  province_slug: string;
  district_name: string | null;
  district_slug: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
  created_at: Date | string;
};

/**
 * Giriş yapmamış ziyaretçiler (ve Google botları) için salt-okunur önizleme
 * verileri. Hiçbir viewer-bağımlı alan (katılım durumu, arkadaş sayısı,
 * düzenleme yetkisi, iletişim e-postası dışındaki kişisel veri) döndürülmez.
 * Coğrafi kapsam filtresi uygulanmaz: published/active kayıtlar herkese açıktır.
 */
@Injectable()
export class PublicService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(BadgesService) private readonly badges: BadgesService,
  ) {}

  async discoveryEvents(input: AuthDiscoveryQuery): Promise<AuthDiscoveryResponse> {
    // Anonymous discovery is separate from ViewerScope feeds: only already-public,
    // published future events, with a minimal DTO. Never session-dependent.
    if (input.districtId) {
      const relation = await this.database.sql<{ id: string }[]>`
        select id from districts
        where id = ${input.districtId} and province_id = ${input.provinceId} limit 1
      `;
      if (!relation.length) {
        throw new HttpException({ code: 'LOCATION_RELATION_INVALID' }, HttpStatus.BAD_REQUEST);
      }
    }
    type DiscoveryRow = {
      slug: string;
      title: string;
      startsAt: Date | string;
      districtId: string | null;
      scope: string;
      districtName: string | null;
      venueName: string | null;
      hasCover: boolean;
    };
    const rows = await this.database.sql<DiscoveryRow[]>`
      select e.slug, e.title, e.starts_at as "startsAt", e.district_id as "districtId", e.scope,
        d.name as "districtName", e.venue_name as "venueName",
        (e.cover_key is not null) as "hasCover"
      from events e
      left join districts d on d.id = e.district_id
      where e.province_id = ${input.provinceId}
        and e.status = 'published'
        and e.starts_at > now()
      order by
        case when ${input.districtId ?? null}::uuid is null
          or e.district_id = ${input.districtId ?? null}::uuid
          or e.scope = 'province' then 0 else 1 end,
        e.starts_at asc, e.id asc
      limit 2
    `;
    const local = input.districtId
      ? rows.filter((row) => row.districtId === input.districtId || row.scope === 'province')
      : rows;
    const expandedToProvince = Boolean(input.districtId && !local.length && rows.length);
    return {
      events: (expandedToProvince ? rows : local).map((row) => ({
        slug: row.slug,
        title: row.title,
        startsAt: iso(row.startsAt),
        districtName: row.districtName,
        venueName: row.venueName,
        coverUrl: row.hasCover
          ? `/api/v1/public/events/${encodeURIComponent(row.slug)}/cover`
          : null,
      })),
      expandedToProvince,
    };
  }

  /**
   * Anonymous homepage payload. Every list applies the same visibility rules as
   * the matching detail preview, so the homepage can never advertise a URL that
   * answers 404 or 307 for a crawler.
   */
  async home(): Promise<PublicHomeResponse> {
    type HomeRow = {
      slug: string;
      title: string;
      meta: string | null;
      hasCover: boolean;
      startsAt?: Date | string | null;
    };
    const [events, groups, organizations, campaigns, cities, totals] = await Promise.all([
      this.database.sql<HomeRow[]>`
        select e.slug, e.title, e.starts_at as "startsAt",
          coalesce(e.venue_name, d.name, pv.name) as meta,
          (e.cover_key is not null) as "hasCover"
        from events e
        join provinces pv on pv.id = e.province_id
        left join districts d on d.id = e.district_id
        where e.status = 'published' and e.starts_at > now()
        order by e.starts_at asc, e.id asc
        limit 6
      `,
      this.database.sql<HomeRow[]>`
        select g.slug, g.name as title,
          concat_ws(' · ', d.name, pv.name) as meta,
          (g.cover_key is not null) as "hasCover"
        from groups g
        join provinces pv on pv.id = g.province_id
        left join districts d on d.id = g.district_id
        where g.status = 'active'
        order by g.member_count desc, g.updated_at desc, g.id asc
        limit 6
      `,
      this.database.sql<HomeRow[]>`
        select op.slug, op.display_name as title,
          concat_ws(' · ', d.name, pv.name) as meta,
          (op.cover_key is not null) as "hasCover"
        from organization_profiles op
        join organizations o on o.id = op.organization_id
        join provinces pv on pv.id = op.province_id
        join districts d on d.id = op.district_id
        where op.status = 'active' and o.status = 'active'
        order by op.follower_count desc, op.updated_at desc, op.id asc
        limit 6
      `,
      this.database.sql<HomeRow[]>`
        select pc.public_id as slug, pc.title,
          concat_ws(' · ', op.display_name, d.name, pv.name) as meta,
          (pc.image_storage_key is not null) as "hasCover"
        from promo_campaigns pc
        join organization_profiles op on op.id = pc.organization_profile_id
        join organizations o on o.id = pc.organization_id
        join provinces pv on pv.id = pc.province_id
        left join districts d on d.id = pc.district_id
        where pc.status = 'active' and o.status = 'active' and op.status = 'active'
          and pc.starts_at <= now() and pc.ends_at > now()
        order by pc.ends_at asc, pc.id asc
        limit 6
      `,
      this.database.sql<{ provinceSlug: string; provinceName: string; total: number }[]>`
        select pv.slug as "provinceSlug", pv.name as "provinceName", count(*)::int as total
        from (
          select province_id from events where status = 'published' and starts_at > now()
          union all
          select province_id from groups where status = 'active'
          union all
          select province_id from organization_profiles where status = 'active'
        ) source
        join provinces pv on pv.id = source.province_id
        group by pv.slug, pv.name
        order by count(*) desc, pv.name asc
        limit 12
      `,
      this.database.sql<
        {
          events: number;
          groups: number;
          organizations: number;
          campaigns: number;
          profiles: number;
        }[]
      >`
        select
          (select count(*) from events where status = 'published' and starts_at > now())::int as events,
          (select count(*) from groups where status = 'active')::int as groups,
          (select count(*) from organization_profiles op
             join organizations o on o.id = op.organization_id
             where op.status = 'active' and o.status = 'active')::int as organizations,
          (select count(*) from promo_campaigns
             where status = 'active' and starts_at <= now() and ends_at > now())::int as campaigns,
          (select count(*) from users
             where status = 'active' and account_kind = 'member')::int as profiles
      `,
    ]);

    const toItem = (row: HomeRow, imagePath: string | null): PublicHomeItem => ({
      slug: row.slug,
      title: row.title,
      meta: row.meta,
      imageUrl: row.hasCover && imagePath ? imagePath : null,
      startsAt: row.startsAt ? iso(row.startsAt) : null,
    });

    return {
      events: events.map((row) =>
        toItem(row, `/api/v1/public/events/${encodeURIComponent(row.slug)}/cover`),
      ),
      groups: groups.map((row) =>
        toItem(row, `/api/v1/public/groups/${encodeURIComponent(row.slug)}/cover`),
      ),
      organizations: organizations.map((row) =>
        toItem(row, `/api/v1/public/organizations/${encodeURIComponent(row.slug)}/media/cover`),
      ),
      campaigns: campaigns.map((row) =>
        toItem(row, `/api/v1/public/campaigns/${encodeURIComponent(row.slug)}/image`),
      ),
      cities,
      totals: totals[0] ?? {
        events: 0,
        groups: 0,
        organizations: 0,
        campaigns: 0,
        profiles: 0,
      },
    };
  }

  /**
   * Anonymous, cursor-paginated list pages. Same visibility rules as the detail
   * previews, so every slug a list emits resolves to a 200 detail page — a card
   * that leads to a redirect or a 404 would be a doorway.
   */
  private async listPage(
    rows: Array<{
      slug: string;
      title: string;
      meta: string | null;
      hasCover: boolean;
      startsAt?: Date | string | null;
    }>,
    imagePath: (slug: string) => string,
    limit: number,
  ): Promise<PublicListResponse> {
    const page = rows.slice(0, limit);
    return {
      entries: page.map((row) => ({
        slug: row.slug,
        title: row.title,
        meta: row.meta,
        imageUrl: row.hasCover ? imagePath(row.slug) : null,
        startsAt: row.startsAt ? iso(row.startsAt) : null,
      })),
      // Cursor is the last slug of the page; the next query resumes after it.
      // Slug is stable and unique, so a list ordered by slug cannot skip a row.
      nextCursor: rows.length > limit ? (page[page.length - 1]?.slug ?? null) : null,
    };
  }

  async eventList(input: PublicListQuery): Promise<PublicListResponse> {
    type Row = {
      slug: string;
      title: string;
      meta: string | null;
      hasCover: boolean;
      startsAt: Date | string;
    };
    const past = input.timing === 'past';
    const rows = await this.database.sql<Row[]>`
      select e.slug, e.title, e.starts_at as "startsAt",
        coalesce(e.venue_name, d.name, pv.name) as meta,
        (e.cover_key is not null) as "hasCover"
      from events e
      join provinces pv on pv.id = e.province_id
      left join districts d on d.id = e.district_id
      where (
        (not ${past}::boolean and e.status = 'published' and e.starts_at > now())
        or (${past}::boolean and e.status in ('published', 'completed') and e.ends_at <= now())
      )
        and (${input.province ?? null}::text is null or pv.slug = ${input.province ?? null})
        and (${input.district ?? null}::text is null or d.slug = ${input.district ?? null})
        and (${input.cursor ?? null}::text is null or e.slug > ${input.cursor ?? null})
      order by e.slug asc
      limit ${input.limit + 1}
    `;
    return this.listPage(
      rows,
      (slug) => `/api/v1/public/events/${encodeURIComponent(slug)}/cover`,
      input.limit,
    );
  }

  async groupList(input: PublicListQuery): Promise<PublicListResponse> {
    type Row = {
      slug: string;
      title: string;
      meta: string | null;
      hasCover: boolean;
    };
    const rows = await this.database.sql<Row[]>`
      select g.slug, g.name as title,
        concat_ws(' · ', d.name, pv.name) as meta,
        (g.cover_key is not null) as "hasCover"
      from groups g
      join provinces pv on pv.id = g.province_id
      left join districts d on d.id = g.district_id
      where g.status = 'active'
        and (${input.province ?? null}::text is null or pv.slug = ${input.province ?? null})
        and (${input.district ?? null}::text is null or d.slug = ${input.district ?? null})
        and (${input.cursor ?? null}::text is null or g.slug > ${input.cursor ?? null})
      order by g.member_count desc, g.slug asc
      limit ${input.limit + 1}
    `;
    return this.listPage(
      rows,
      (slug) => `/api/v1/public/groups/${encodeURIComponent(slug)}/cover`,
      input.limit,
    );
  }

  async organizationList(input: PublicListQuery): Promise<PublicListResponse> {
    type Row = {
      slug: string;
      title: string;
      meta: string | null;
      hasCover: boolean;
    };
    const rows = await this.database.sql<Row[]>`
      select op.slug, op.display_name as title,
        concat_ws(' · ', d.name, pv.name) as meta,
        (op.cover_key is not null) as "hasCover"
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      join provinces pv on pv.id = op.province_id
      join districts d on d.id = op.district_id
      where op.status = 'active' and o.status = 'active'
        and (${input.province ?? null}::text is null or pv.slug = ${input.province ?? null})
        and (${input.district ?? null}::text is null or d.slug = ${input.district ?? null})
        and (${input.cursor ?? null}::text is null or op.slug > ${input.cursor ?? null})
      order by op.follower_count desc, op.slug asc
      limit ${input.limit + 1}
    `;
    return this.listPage(
      rows,
      (slug) => `/api/v1/public/organizations/${encodeURIComponent(slug)}/media/cover`,
      input.limit,
    );
  }

  async campaignList(input: PublicListQuery): Promise<PublicListResponse> {
    type Row = {
      slug: string;
      title: string;
      meta: string | null;
      hasCover: boolean;
    };
    const rows = await this.database.sql<Row[]>`
      select pc.public_id as slug, pc.title,
        concat_ws(' · ', op.display_name, d.name, pv.name) as meta,
        (pc.image_storage_key is not null) as "hasCover"
      from promo_campaigns pc
      join organization_profiles op on op.id = pc.organization_profile_id
      join organizations o on o.id = pc.organization_id
      join provinces pv on pv.id = pc.province_id
      left join districts d on d.id = pc.district_id
      where pc.status = 'active' and o.status = 'active' and op.status = 'active'
        and pc.starts_at <= now() and pc.ends_at > now()
        and (${input.province ?? null}::text is null or pv.slug = ${input.province ?? null})
        and (${input.district ?? null}::text is null or d.slug = ${input.district ?? null})
        and (${input.cursor ?? null}::text is null or pc.public_id::text > ${input.cursor ?? null})
      order by pc.public_id asc
      limit ${input.limit + 1}
    `;
    return this.listPage(
      rows,
      (slug) => `/api/v1/public/campaigns/${encodeURIComponent(slug)}/image`,
      input.limit,
    );
  }

  /**
   * Provinces that hold at least one public item, with per-kind counts. The
   * counts are what keeps the city set doorway-safe: a province with zero
   * content never gets a hub page.
   */
  private async cityRows(): Promise<
    Array<{
      slug: string;
      name: string;
      events: number;
      groups: number;
      organizations: number;
      campaigns: number;
      posts: number;
      news: number;
      updatedAt: Date | null;
    }>
  > {
    return this.database.sql<
      Array<{
        slug: string;
        name: string;
        events: number;
        groups: number;
        organizations: number;
        campaigns: number;
        posts: number;
        news: number;
        updatedAt: Date | null;
      }>
    >`
      select pv.slug, pv.name,
        (select count(*)::int from events e
          where e.province_id = pv.id and e.status = 'published') as events,
        (select count(*)::int from groups g
          where g.province_id = pv.id and g.status = 'active') as groups,
        (select count(*)::int from organization_profiles op
          join organizations o on o.id = op.organization_id
          where op.province_id = pv.id and op.status = 'active' and o.status = 'active') as organizations,
        (select count(*)::int from promo_campaigns pc
          join organizations o on o.id = pc.organization_id
          join organization_profiles op on op.id = pc.organization_profile_id
          where pc.province_id = pv.id and pc.status = 'active'
            and o.status = 'active' and op.status = 'active'
            and pc.starts_at <= now() and pc.ends_at > now()) as campaigns,
        (select count(*)::int from posts p
          where p.province_id = pv.id and p.status = 'published' and p.visibility = 'public') as posts,
        coalesce(news.count, 0) as news,
        -- Newest change among the province's public items. The sitemap turns
        -- this into <lastmod>; GREATEST ignores NULLs, so a province whose
        -- content is only one kind still carries that kind's timestamp.
        greatest(
          (select max(e.updated_at) from events e
            where e.province_id = pv.id and e.status = 'published'),
          (select max(g.updated_at) from groups g
            where g.province_id = pv.id and g.status = 'active'),
          (select max(op.updated_at) from organization_profiles op
            join organizations o on o.id = op.organization_id
            where op.province_id = pv.id and op.status = 'active' and o.status = 'active'),
          (select max(pc.updated_at) from promo_campaigns pc
            join organizations o on o.id = pc.organization_id
            join organization_profiles op on op.id = pc.organization_profile_id
            where pc.province_id = pv.id and pc.status = 'active'
              and o.status = 'active' and op.status = 'active'
              and pc.starts_at <= now() and pc.ends_at > now()),
          (select max(p.updated_at) from posts p
            where p.province_id = pv.id and p.status = 'published' and p.visibility = 'public'),
          news.updated_at
        ) as "updatedAt"
      from provinces pv
      left join (
        select province_id, count(*)::int as count, max(updated_at) as updated_at
        from public_news_publications group by province_id
      ) news on news.province_id = pv.id
      order by pv.name asc
    `;
  }

  private cityNode(row: {
    slug: string;
    name: string;
    events: number;
    groups: number;
    organizations: number;
    campaigns: number;
    posts: number;
    news: number;
    updatedAt: Date | null;
  }): PublicCity {
    return {
      slug: row.slug,
      name: row.name,
      counts: {
        events: row.events,
        groups: row.groups,
        organizations: row.organizations,
        campaigns: row.campaigns,
        posts: row.posts,
        ...(row.news ? { news: row.news } : {}),
      },
      total:
        row.events + row.groups + row.organizations + row.campaigns + row.posts + (row.news ?? 0),
      updatedAt: row.updatedAt ? iso(row.updatedAt) : null,
    };
  }

  /** Cities worth indexing, busiest first. */
  async cityList(): Promise<PublicCityListResponse> {
    const rows = await this.cityRows();
    return {
      cities: rows
        .map((row) => this.cityNode(row))
        .filter((city) => city.total > 0)
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    };
  }

  /** One city hub, or null when it holds nothing and should 404. */
  async cityHub(slug: string): Promise<PublicCityResponse | null> {
    const rows = await this.cityRows();
    const row = rows.find((item) => item.slug === slug);
    if (!row) return null;
    const city = this.cityNode(row);
    return city.total > 0 ? { city } : null;
  }

  /**
   * Districts that hold at least one public item, with the same per-kind counts
   * the city hubs use. A district is only reachable through its province, so the
   * province slug travels with each row.
   */
  private async districtRows(): Promise<
    Array<{
      provinceSlug: string;
      provinceName: string;
      slug: string;
      name: string;
      events: number;
      groups: number;
      organizations: number;
      campaigns: number;
      posts: number;
      updatedAt: Date | null;
    }>
  > {
    return this.database.sql<
      Array<{
        provinceSlug: string;
        provinceName: string;
        slug: string;
        name: string;
        events: number;
        groups: number;
        organizations: number;
        campaigns: number;
        posts: number;
        updatedAt: Date | null;
      }>
    >`
      select pv.slug as "provinceSlug", pv.name as "provinceName", d.slug, d.name,
        (select count(*)::int from events e
          where e.district_id = d.id and e.status = 'published') as events,
        (select count(*)::int from groups g
          where g.district_id = d.id and g.status = 'active') as groups,
        (select count(*)::int from organization_profiles op
          join organizations o on o.id = op.organization_id
          where op.district_id = d.id and op.status = 'active' and o.status = 'active') as organizations,
        (select count(*)::int from promo_campaigns pc
          join organizations o on o.id = pc.organization_id
          join organization_profiles op on op.id = pc.organization_profile_id
          where pc.district_id = d.id and pc.status = 'active'
            and o.status = 'active' and op.status = 'active'
            and pc.starts_at <= now() and pc.ends_at > now()) as campaigns,
        (select count(*)::int from posts p
          where p.district_id = d.id) as posts,
        -- Same rule as the province hubs, scoped to the district.
        greatest(
          (select max(e.updated_at) from events e
            where e.district_id = d.id and e.status = 'published'),
          (select max(g.updated_at) from groups g
            where g.district_id = d.id and g.status = 'active'),
          (select max(op.updated_at) from organization_profiles op
            join organizations o on o.id = op.organization_id
            where op.district_id = d.id and op.status = 'active' and o.status = 'active'),
          (select max(pc.updated_at) from promo_campaigns pc
            join organizations o on o.id = pc.organization_id
            join organization_profiles op on op.id = pc.organization_profile_id
            where pc.district_id = d.id and pc.status = 'active'
              and o.status = 'active' and op.status = 'active'
              and pc.starts_at <= now() and pc.ends_at > now()),
          (select max(p.updated_at) from posts p
            where p.district_id = d.id)
        ) as "updatedAt"
      from districts d
      join provinces pv on pv.id = d.province_id
      order by pv.name asc, d.name asc
    `;
  }

  private districtNode(row: {
    provinceSlug: string;
    provinceName: string;
    slug: string;
    name: string;
    events: number;
    groups: number;
    organizations: number;
    campaigns: number;
    posts: number;
    updatedAt: Date | null;
  }): PublicDistrict {
    return {
      slug: row.slug,
      name: row.name,
      provinceSlug: row.provinceSlug,
      provinceName: row.provinceName,
      counts: {
        events: row.events,
        groups: row.groups,
        organizations: row.organizations,
        campaigns: row.campaigns,
        posts: row.posts,
      },
      total: row.events + row.groups + row.organizations + row.campaigns + row.posts,
      updatedAt: row.updatedAt ? iso(row.updatedAt) : null,
    };
  }

  /** Districts worth indexing. Empty districts never appear here. */
  async districtList(): Promise<PublicDistrictListResponse> {
    const rows = await this.districtRows();
    return {
      districts: rows
        .map((row) => this.districtNode(row))
        .filter((district) => district.total > 0)
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    };
  }

  /**
   * One district hub, or null when it holds nothing and should 404. Addressing it
   * through its province keeps the URL honest: the same district slug exists in
   * many provinces, so a bare district slug would be ambiguous.
   */
  async districtHub(
    provinceSlug: string,
    districtSlug: string,
  ): Promise<PublicDistrictResponse | null> {
    const rows = await this.districtRows();
    const row = rows.find(
      (item) => item.provinceSlug === provinceSlug && item.slug === districtSlug,
    );
    if (!row) return null;
    const district = this.districtNode(row);
    return district.total > 0 ? { district } : null;
  }

  async sitemap(): Promise<{
    events: Array<{ slug: string; updatedAt: string }>;
    groups: Array<{ slug: string; updatedAt: string }>;
    organizations: Array<{ slug: string; updatedAt: string }>;
    campaigns: Array<{ slug: string; updatedAt: string }>;
    profiles: Array<{ slug: string; updatedAt: string }>;
    posts: Array<{ slug: string; updatedAt: string }>;
  }> {
    const [events, groups, organizations, campaigns, profiles, posts] = await Promise.all([
      this.database.sql<Array<{ slug: string; updatedAt: Date | string }>>`
        select e.slug, greatest(e.updated_at, e.published_at) as "updatedAt"
        from events e
        where e.status in ('published', 'completed')
        order by 2 desc
        limit 5000
      `,
      this.database.sql<Array<{ slug: string; updatedAt: Date | string }>>`
        select g.slug, g.updated_at as "updatedAt"
        from groups g
        where g.status = 'active'
        order by g.updated_at desc
        limit 5000
      `,
      this.database.sql<Array<{ slug: string; updatedAt: Date | string }>>`
        select op.slug, op.updated_at as "updatedAt"
        from organization_profiles op
        join organizations o on o.id = op.organization_id
        where op.status = 'active'
          and o.status = 'active'
        order by op.updated_at desc
        limit 5000
      `,
      this.database.sql<Array<{ slug: string; updatedAt: Date | string }>>`
        select pc.public_id as slug, pc.updated_at as "updatedAt"
        from promo_campaigns pc
        join organizations o on o.id = pc.organization_id
        join organization_profiles op on op.id = pc.organization_profile_id
        where pc.status = 'active'
          and o.status = 'active'
          and op.status = 'active'
          and pc.starts_at <= now()
          and pc.ends_at > now()
        order by pc.updated_at desc
        limit 5000
      `,
      // Profiles are indexed by username; only active member accounts are listed.
      this.database.sql<Array<{ slug: string; updatedAt: Date | string }>>`
        select up.username as slug, up.updated_at as "updatedAt"
        from user_profiles up
        join users u on u.id = up.user_id
        where u.status = 'active'
          and u.account_kind = 'member'
        order by up.updated_at desc
        limit 5000
      `,
      // Only already-public posts: anything narrower is viewer-dependent and would
      // render as not found for a crawler.
      this.database.sql<Array<{ slug: string; updatedAt: Date | string }>>`
        select p.public_id as slug, greatest(p.updated_at, p.published_at) as "updatedAt"
        from posts p
        where p.status = 'published'
          and p.visibility = 'public'
        order by 2 desc
        limit 5000
      `,
    ]);
    const map = (rows: Array<{ slug: string; updatedAt: Date | string }>) =>
      rows.map((row) => ({ slug: row.slug, updatedAt: iso(row.updatedAt) }));
    return {
      events: map(events),
      groups: map(groups),
      organizations: map(organizations),
      campaigns: map(campaigns),
      profiles: map(profiles),
      posts: map(posts),
    };
  }

  async eventPreview(slug: string): Promise<PublicEventPreview> {
    const rows = await this.database.sql<EventPreviewRow[]>`
      select
        e.id,
        e.public_id as "publicId",
        e.slug,
        e.title,
        e.description,
        ec.slug as "categorySlug",
        ec.name_key as "categoryNameKey",
        e.organizer_type as "organizerType",
        e.organizer_user_id as "organizerUserId",
        oup.first_name as "organizerFirstName",
        oup.last_name as "organizerLastName",
        oup.hide_last_name as "organizerHideLastName",
        oup.username as "organizerUsername",
        og.slug as "organizerGroupSlug",
        og.name as "organizerGroupName",
        e.scope,
        e.event_type as "eventType", e.attendance_mode as "attendanceMode",
        e.status,
        e.province_id as "provinceId",
        e.district_id as "districtId",
        pv.name as "provinceName",
        dt.name as "districtName",
        pv.slug as "provinceSlug",
        dt.slug as "districtSlug",
        e.capacity,
        e.confirmed_count as "confirmedCount",
        e.waitlist_count as "waitlistCount",
        e.starts_at as "startsAt",
        e.ends_at as "endsAt",
        e.registration_deadline as "registrationDeadline",
        e.venue_name as "venueName",
        e.address_text as "addressText",
        e.maps_url as "mapsUrl",
        e.summary,
        e.agenda_text as "agendaText",
        e.contact_name as "contactName",
        e.contact_phone as "contactPhone",
        e.contact_email as "contactEmail",
        e.contact_url as "contactUrl",
        e.cover_key as "coverKey",
        e.published_at as "publishedAt",
        e.created_at as "createdAt"
      from events e
      join event_categories ec on ec.id = e.category_id
      join provinces pv on pv.id = e.province_id
      left join districts dt on dt.id = e.district_id
      left join user_profiles oup on oup.user_id = e.organizer_user_id
      left join groups og on og.id = e.organizer_group_id
      where e.slug = ${slug}
        and e.status in ('published', 'completed')
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('EVENT_NOT_FOUND');
    const displayName =
      row.organizerType === 'group'
        ? (row.organizerGroupName ?? 'Grup')
        : `${row.organizerFirstName ?? 'SosyoSpark'}${row.organizerHideLastName ? '' : ` ${row.organizerLastName ?? ''}`}`.trim();
    return {
      publicId: row.publicId,
      slug: row.slug,
      title: row.title,
      description: row.description,
      categorySlug: row.categorySlug,
      categoryNameKey: row.categoryNameKey,
      organizerType: row.organizerType,
      organizerDisplayName: displayName,
      organizerGroupSlug: row.organizerGroupSlug,
      organizerUsername: row.organizerUsername,
      scope: row.scope,
      eventType: row.eventType,
      attendanceMode: row.attendanceMode,
      status: row.status,
      provinceId: row.provinceId,
      districtId: row.districtId,
      provinceName: row.provinceName,
      districtName: row.districtName,
      provinceSlug: row.provinceSlug,
      districtSlug: row.districtSlug,
      capacity: Number(row.capacity),
      confirmedCount: Number(row.confirmedCount),
      waitlistCount: Number(row.waitlistCount),
      remainingCapacity: Math.max(Number(row.capacity) - Number(row.confirmedCount), 0),
      startsAt: iso(row.startsAt),
      endsAt: iso(row.endsAt),
      registrationDeadline: iso(row.registrationDeadline),
      venueName: row.venueName,
      addressText: row.addressText,
      mapsUrl: row.mapsUrl,
      summary: row.summary,
      agendaText: row.agendaText,
      contactName: row.contactName,
      contactPhone: row.contactPhone,
      contactEmail: row.contactEmail,
      contactUrl: row.contactUrl,
      coverUrl: row.coverKey ? `/api/v1/public/events/${row.slug}/cover` : null,
      publishedAt: row.publishedAt ? iso(row.publishedAt) : null,
      createdAt: iso(row.createdAt),
    };
  }

  async eventCover(slug: string) {
    const rows = await this.database.sql<{ coverKey: string | null }[]>`
      select e.cover_key as "coverKey"
      from events e
      where e.slug = ${slug}
        and e.status in ('published', 'completed')
      limit 1
    `;
    const key = rows[0]?.coverKey;
    if (!key) throw notFound('EVENT_IMAGE_NOT_FOUND');
    return this.storage.getObject(key);
  }

  async groupPreview(slug: string): Promise<PublicGroupPreview> {
    const rows = await this.database.sql<GroupPreviewRow[]>`
      select
        g.public_id as "publicId",
        g.slug,
        g.name,
        g.description,
        gc.slug as "categorySlug",
        gc.name_key as "categoryNameKey",
        g.scope,
        pv.name as "provinceName",
        dt.name as "districtName",
        g.member_count as "memberCount",
        g.post_count as "postCount",
        g.avatar_key as "avatarKey",
        g.cover_key as "coverKey",
        g.created_at as "createdAt"
      from groups g
      join group_categories gc on gc.id = g.category_id
      join provinces pv on pv.id = g.province_id
      left join districts dt on dt.id = g.district_id
      where g.slug = ${slug}
        and g.status = 'active'
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('GROUP_NOT_FOUND');
    return {
      publicId: row.publicId,
      slug: row.slug,
      name: row.name,
      description: row.description,
      categorySlug: row.categorySlug,
      categoryNameKey: row.categoryNameKey,
      scope: row.scope,
      provinceName: row.provinceName,
      districtName: row.districtName,
      memberCount: Number(row.memberCount),
      postCount: Number(row.postCount),
      avatarUrl: row.avatarKey ? `/api/v1/public/groups/${row.slug}/avatar` : null,
      coverUrl: row.coverKey ? `/api/v1/public/groups/${row.slug}/cover` : null,
      createdAt: iso(row.createdAt),
    };
  }

  async groupImage(slug: string, kind: 'avatar' | 'cover') {
    const rows = await this.database.sql<
      {
        avatarKey: string | null;
        coverKey: string | null;
      }[]
    >`
      select g.avatar_key as "avatarKey", g.cover_key as "coverKey"
      from groups g
      where g.slug = ${slug}
        and g.status = 'active'
      limit 1
    `;
    const key = kind === 'avatar' ? rows[0]?.avatarKey : rows[0]?.coverKey;
    if (!key) throw notFound('GROUP_IMAGE_NOT_FOUND');
    return this.storage.getObject(key);
  }

  async organizationPreview(slug: string): Promise<PublicOrganizationPreview> {
    const rows = await this.database.sql<OrganizationPreviewRow[]>`
      select
        op.public_id as "publicId",
        o.public_id as "organizationPublicId",
        op.slug,
        o.type,
        op.display_name as "displayName",
        op.description,
        op.address_text as "addressText",
        op.public_phone as "publicPhone",
        op.public_email as "publicEmail",
        op.website_url as "websiteUrl",
        (op.logo_key is not null) as "hasLogo",
        (op.cover_key is not null) as "hasCover",
        op.verified,
        p.name as "provinceName",
        p.slug as "provinceSlug",
        d.name as "districtName",
        d.slug as "districtSlug",
        op.follower_count as "followerCount"
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      join provinces p on p.id = op.province_id
      join districts d on d.id = op.district_id
      where op.id = (select profile_id from organization_profile_addresses where slug = ${slug})
        and op.status = 'active'
        and o.status = 'active'
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('ORGANIZATION_NOT_FOUND');
    return {
      publicId: row.publicId,
      organizationPublicId: row.organizationPublicId,
      slug: row.slug,
      type: row.type,
      displayName: row.displayName,
      description: row.description,
      addressText: row.addressText,
      publicPhone: row.publicPhone,
      publicEmail: row.publicEmail,
      websiteUrl: row.websiteUrl,
      logoUrl: row.hasLogo ? `/api/v1/public/organizations/${row.slug}/media/logo` : null,
      coverUrl: row.hasCover ? `/api/v1/public/organizations/${row.slug}/media/cover` : null,
      verified: row.verified,
      provinceName: row.provinceName,
      provinceSlug: row.provinceSlug,
      districtName: row.districtName,
      districtSlug: row.districtSlug,
      followerCount: Number(row.followerCount),
    };
  }

  async organizationImage(slug: string, kind: 'logo' | 'cover') {
    const rows = await this.database.sql<
      {
        logoKey: string | null;
        coverKey: string | null;
      }[]
    >`
      select op.logo_key as "logoKey", op.cover_key as "coverKey"
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      where op.id = (select profile_id from organization_profile_addresses where slug = ${slug})
        and op.status = 'active'
        and o.status = 'active'
      limit 1
    `;
    const key = kind === 'logo' ? rows[0]?.logoKey : rows[0]?.coverKey;
    if (!key) throw notFound('ORGANIZATION_IMAGE_NOT_FOUND');
    return this.storage.getObject(key);
  }

  async campaignPreview(publicId: string): Promise<PublicCampaignPreview> {
    const rows = await this.database.sql<CampaignPreviewRow[]>`
      select pc.public_id, op.slug as organization_slug, op.display_name as organization_name,
        op.logo_key as organization_logo_key,
        pc.title, pc.description, pc.benefit_text, pc.terms_text, pc.category, pc.status,
        pc.image_storage_key, pr.name as province_name, pr.slug as province_slug,
        d.name as district_name, d.slug as district_slug,
        pc.starts_at, pc.ends_at, pc.created_at
      from promo_campaigns pc
      join organization_profiles op on op.id = pc.organization_profile_id
      join organizations o on o.id = pc.organization_id
      join provinces pr on pr.id = pc.province_id
      left join districts d on d.id = pc.district_id
      where pc.public_id = ${publicId}
        and pc.status = 'active'
        and o.status = 'active'
        and op.status = 'active'
        and pc.starts_at <= now()
        and pc.ends_at > now()
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('CAMPAIGN_NOT_FOUND');
    return {
      publicId: row.public_id,
      organizationSlug: row.organization_slug,
      organizationName: row.organization_name,
      organizationLogoUrl: row.organization_logo_key
        ? `/api/v1/public/organizations/${row.organization_slug}/media/logo`
        : null,
      title: row.title,
      description: row.description,
      benefitText: row.benefit_text,
      termsText: row.terms_text,
      category: row.category,
      status: row.status,
      imageUrl: row.image_storage_key ? `/api/v1/public/campaigns/${row.public_id}/image` : null,
      provinceName: row.province_name,
      provinceSlug: row.province_slug,
      districtName: row.district_name,
      districtSlug: row.district_slug,
      startsAt: iso(row.starts_at),
      endsAt: iso(row.ends_at),
      createdAt: iso(row.created_at),
    };
  }

  async campaignImage(publicId: string) {
    const rows = await this.database.sql<{ imageKey: string | null }[]>`
      select pc.image_storage_key as "imageKey"
      from promo_campaigns pc
      join organizations o on o.id = pc.organization_id
      join organization_profiles op on op.id = pc.organization_profile_id
      where pc.public_id = ${publicId}
        and pc.status = 'active'
        and o.status = 'active'
        and op.status = 'active'
        and pc.starts_at <= now()
        and pc.ends_at > now()
      limit 1
    `;
    const key = rows[0]?.imageKey;
    if (!key) throw notFound('CAMPAIGN_IMAGE_NOT_FOUND');
    return this.storage.getObject(key);
  }

  /**
   * Anonymous profile preview. No viewer relation is available, so friendship
   * status, blocks and social context stay out of the payload. The friend count
   * follows the profile's own visibility setting.
   */
  async profilePreview(username: string): Promise<PublicProfilePreview> {
    const rows = await this.database.sql<ProfilePreviewRow[]>`
      select
        up.user_id as "userId",
        up.username,
        up.first_name as "firstName",
        up.last_name as "lastName",
        up.hide_last_name as "hideLastName",
        up.bio,
        up.avatar_key as "avatarKey",
        up.cover_key as "coverKey",
        up.friend_list_visibility as "friendListVisibility",
        up.created_at as "memberSince",
        pr.slug as "provinceSlug",
        pr.name as "provinceName",
        d.slug as "districtSlug",
        d.name as "districtName"
      from user_profiles up
      join users u on u.id = up.user_id
      left join user_locations ul on ul.user_id = u.id and ul.is_active = true
      left join provinces pr on pr.id = ul.province_id
      left join districts d on d.id = ul.district_id
      where up.normalized_username = ${normalizeUsername(username)}
        and u.status = 'active'
        and u.account_kind = 'member'
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('PROFILE_NOT_FOUND');

    const [friendCount, badges, interests] = await Promise.all([
      row.friendListVisibility === 'public' ? friendCountFor(this.database, row.userId) : null,
      this.badges.listForUser(row.userId),
      this.database.sql<{ publicId: string; name: string; slug: string }[]>`
        select i.public_id as "publicId", i.name, i.slug
        from user_interests ui
        join interests i on i.id = ui.interest_id
        where ui.user_id = ${row.userId} and i.active = true
        order by i.position asc, i.name asc
      `,
    ]);

    const lastName = row.hideLastName ? null : row.lastName;
    const displayName = row.hideLastName
      ? `${row.firstName}${row.lastName.trim() ? ` ${maskLastName(row.lastName)}` : ''}`
      : `${row.firstName} ${row.lastName}`.trim();

    return {
      username: row.username,
      displayName,
      firstName: row.firstName,
      lastName,
      bio: row.bio,
      coverUrl: row.coverKey ? `/api/v1/public/profiles/${row.username}/cover` : null,
      avatar: {
        kind: 'placeholder',
        initials: `${row.firstName.charAt(0)}${row.lastName.charAt(0)}`.toLocaleUpperCase('tr-TR'),
        avatarKey: null,
        avatarUrl: row.avatarKey ? `/api/v1/public/profiles/${row.username}/avatar` : null,
      },
      memberSince: iso(row.memberSince),
      location:
        row.provinceSlug && row.districtSlug
          ? {
              provinceSlug: row.provinceSlug,
              provinceName: row.provinceName ?? '',
              districtSlug: row.districtSlug,
              districtName: row.districtName ?? '',
            }
          : null,
      friendCount,
      badges,
      interests,
    };
  }

  async profileImage(username: string, kind: 'avatar' | 'cover') {
    const rows = await this.database.sql<{ avatarKey: string | null; coverKey: string | null }[]>`
      select up.avatar_key as "avatarKey", up.cover_key as "coverKey"
      from user_profiles up
      join users u on u.id = up.user_id
      where up.normalized_username = ${normalizeUsername(username)}
        and u.status = 'active'
        and u.account_kind = 'member'
      limit 1
    `;
    const key = kind === 'avatar' ? rows[0]?.avatarKey : rows[0]?.coverKey;
    if (!key) throw notFound('PROFILE_IMAGE_NOT_FOUND');
    return this.storage.getObject(key);
  }

  /**
   * Anonymous post preview. Only posts that are public already are exposed —
   * same_city and friends posts would depend on a viewer and render as not found.
   */
  async postPreview(publicId: string): Promise<PublicPostPreview> {
    const rows = await this.database.sql<PostPreviewRow[]>`
      select
        p.id,
        p.public_id as "publicId",
        p.author_user_id as "authorUserId",
        up.username,
        up.first_name as "firstName",
        up.last_name as "lastName",
        up.hide_last_name as "hideLastName",
        up.avatar_key as "avatarKey",
        o.public_id as "organizationPublicId",
        op.slug as "organizationSlug",
        op.display_name as "organizationName",
        op.logo_key as "organizationLogoKey",
        op.verified as "organizationVerified",
        p.scope,
        p.visibility,
        p.kind,
        pr.name as "provinceName",
        d.name as "districtName",
        p.body,
        p.published_at as "publishedAt",
        p.like_count as "likeCount",
        p.comment_count as "commentCount",
        e.slug as "eventSlug",
        e.title as "eventTitle"
      from posts p
      join user_profiles up on up.user_id = p.author_user_id
      join provinces pr on pr.id = p.province_id
      left join districts d on d.id = p.district_id
      left join organizations o on o.id = p.organization_id
      left join organization_profiles op on op.organization_id = o.id and op.status = 'active'
      left join events e on e.id = p.event_id
      where p.public_id = ${publicId}
        and p.status = 'published'
        and p.visibility = 'public'
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('POST_NOT_FOUND');

    const media = await this.database.sql<
      {
        id: string;
        mediaType: 'image' | 'video';
        mimeType: string;
        width: number | null;
        height: number | null;
        sizeBytes: number;
        position: number;
      }[]
    >`
      select pm.id, pm.media_type as "mediaType", pm.mime_type as "mimeType",
        pm.width, pm.height, pm.size_bytes as "sizeBytes", pm.position
      from post_media pm
      where pm.post_id = ${row.id}
      order by pm.position asc
    `;

    return {
      publicId: row.publicId,
      author: {
        userId: row.authorUserId,
        username: row.username,
        displayName: row.hideLastName
          ? `${row.firstName}${row.lastName.trim() ? ` ${maskLastName(row.lastName)}` : ''}`
          : `${row.firstName} ${row.lastName}`.trim(),
        avatarKey: null,
        avatarUrl: row.avatarKey ? `/api/v1/public/profiles/${row.username}/avatar` : null,
      },
      organization:
        row.organizationPublicId && row.organizationSlug && row.organizationName
          ? {
              publicId: row.organizationPublicId,
              slug: row.organizationSlug,
              name: row.organizationName,
              logoUrl: row.organizationLogoKey
                ? `/api/v1/public/organizations/${row.organizationSlug}/media/logo`
                : null,
              verified: row.organizationVerified ?? false,
            }
          : null,
      scope: row.scope,
      visibility: row.visibility,
      kind: row.kind,
      provinceName: row.provinceName,
      districtName: row.districtName,
      body: row.body,
      publishedAt: iso(row.publishedAt),
      media: media.map((item) => ({
        id: item.id,
        mediaType: item.mediaType,
        mimeType: item.mimeType,
        width: item.width,
        height: item.height,
        sizeBytes: item.sizeBytes,
        position: item.position,
        url: `/api/v1/public/posts/${row.publicId}/media/${item.id}`,
      })),
      likeCount: Number(row.likeCount),
      commentCount: Number(row.commentCount),
      event:
        row.eventSlug && row.eventTitle ? { slug: row.eventSlug, title: row.eventTitle } : null,
    };
  }

  async postMediaFile(publicId: string, mediaId: string) {
    const rows = await this.database.sql<{ storageKey: string; mediaType: string }[]>`
      select pm.storage_key as "storageKey", pm.media_type as "mediaType"
      from post_media pm
      join posts p on p.id = pm.post_id
      where p.public_id = ${publicId}
        and pm.id = ${mediaId}
        and p.status = 'published'
        and p.visibility = 'public'
      limit 1
    `;
    const row = rows[0];
    if (!row) throw notFound('POST_MEDIA_NOT_FOUND');
    // Videos keep their original bytes; images go through the derivative pipeline.
    return this.storage.getObject(row.storageKey, { original: row.mediaType === 'video' });
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function notFound(code: string): HttpException {
  return new HttpException({ code, message: code }, HttpStatus.NOT_FOUND);
}

function maskLastName(lastName: string): string {
  const trimmed = lastName.trim();
  return trimmed ? `${trimmed.charAt(0)}${'*'.repeat(Math.max(1, trimmed.length - 1))}` : '';
}

async function friendCountFor(database: DatabaseClient, userId: string): Promise<number> {
  const rows = await database.sql<{ count: string }[]>`
    select count(*)::text as count
    from friendships
    where user_low_id = ${userId} or user_high_id = ${userId}
  `;
  return Number(rows[0]?.count ?? 0);
}
