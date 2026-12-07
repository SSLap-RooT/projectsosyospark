import { HttpException, Inject, Injectable } from '@nestjs/common';
import {
  publicNewsSitemapPageSize,
  type PublicNewsCard,
  type PublicNewsQuery,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

type HeadlineRow = Omit<PublicNewsCard, 'publishedAt' | 'updatedAt' | 'imageUrl'> & {
  body: string;
  coverId: string | null;
  editorialImageId: string | null;
  publicId: string;
  postId: string | null;
  publishedAt: Date | string;
  updatedAt: Date | string;
};

function mediaUrl(slug: string, id: string) {
  return `/api/v1/public/news/${slug}/media/${id}`;
}

function headline(row: HeadlineRow): PublicNewsCard {
  const { coverId, editorialImageId, publicId, postId: _postId, body: _body, ...card } = row;
  return {
    ...card,
    imageUrl: editorialImageId
      ? mediaUrl(editorialImageId, editorialImageId)
      : coverId
        ? mediaUrl(publicId, coverId)
        : null,
    imageGenerated: Boolean(editorialImageId && row.imageGenerated),
    publishedAt: new Date(row.publishedAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

@Injectable()
export class PublicNewsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
  ) {}

  private async headlines(query: PublicNewsQuery, slug?: string) {
    const sql = this.database.sql;
    const timestamp = query.before ?? null;
    const after = query.beforeSlug ?? null;
    const legacyId = slug && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(slug) ? slug : null;
    return sql<HeadlineRow[]>`
      select chosen.*, picture.id as "coverId"
      from (
        select publication.slug, publication.public_id as "publicId",
          coalesce(e.title, r.title) as title, coalesce(e.summary, left(r.body, 160)) as summary,
          coalesce(e.body, r.body) as body, coalesce(e.category, r.category) as category,
          p.slug as "provinceSlug", p.name as "provinceName", d.name as "districtName",
          coalesce(e.source_name, 'SosyoSpark') as "sourceName", e.source_url as "sourceUrl",
          publication.published_at as "publishedAt", publication.updated_at as "updatedAt",
          case when publication.origin = 'community' then publication.post_id end as "postId",
          case when e.image_storage_key is not null then e.public_id end as "editorialImageId",
          coalesce(e.image_generated, false) as "imageGenerated",
          publisher.username as "publisherUsername",
          nullif(trim(concat_ws(' ', publisher.first_name,
            case when not publisher.hide_last_name then publisher.last_name end)), '') as "publisherDisplayName"
        from public_news_publications publication
        left join editorial_news e on publication.origin = 'editorial' and e.public_id = publication.public_id
        left join local_news n on publication.origin = 'community' and n.public_id = publication.public_id
        left join local_news_revisions r on r.news_id = n.id and r.revision = n.published_revision
        join provinces p on p.id = publication.province_id
        left join districts d on d.id = coalesce(e.district_id, n.district_id)
        left join users publisher_account on publisher_account.id = publication.publisher_user_id
          and publisher_account.status = 'active' and publisher_account.account_kind = 'member'
        left join user_profiles publisher on publisher.user_id = publisher_account.id
        where (${timestamp}::timestamptz is null or (publication.published_at, publication.slug) < (${timestamp}::timestamptz, ${after}::text))
        ${query.province ? sql`and p.slug = ${query.province}` : sql``}
        ${query.category ? sql`and coalesce(e.category, r.category) = ${query.category}` : sql``}
        ${query.publisher ? sql`and publisher.username = ${query.publisher}` : sql``}
        ${slug ? sql`and (publication.slug = ${slug} or (publication.origin = 'community' and publication.public_id = ${legacyId}::uuid))` : sql``}
        order by publication.published_at desc, publication.slug desc limit ${query.limit + 1}
      ) chosen
      left join lateral (
        select id from post_media where post_id = chosen."postId" and media_type = 'image'
        order by position limit 1
      ) picture on true
      order by chosen."publishedAt" desc, chosen.slug desc`;
  }

  async list(query: PublicNewsQuery) {
    const rows = await this.headlines(query);
    const entries = rows.slice(0, query.limit).map(headline);
    const last = entries.at(-1);
    return {
      entries,
      next:
        rows.length > query.limit && last
          ? { before: last.publishedAt, beforeSlug: last.slug }
          : null,
    };
  }

  async article(slug: string) {
    const [row] = await this.headlines({ limit: 1 }, slug);
    if (!row) throw new HttpException({ code: 'PUBLIC_NEWS_NOT_FOUND' }, 404);
    const media = row.postId
      ? await this.database.sql<{ id: string; type: 'image' | 'video' }[]>`
      select m.id, m.media_type as type
      from post_media m join public_news_publications publication on publication.post_id = m.post_id
      where publication.origin = 'community' and publication.public_id = ${row.publicId}
      order by m.position`
      : [];
    const card = headline(row);
    return {
      ...card,
      body: row.body,
      media:
        row.editorialImageId && card.imageUrl
          ? [{ type: 'image' as const, url: card.imageUrl }]
          : media.map((item) => ({ type: item.type, url: mediaUrl(row.publicId, item.id) })),
    };
  }

  async media(newsId: string, mediaId: string) {
    const sql = this.database.sql;
    const [row] = await sql<{ storageKey: string; type: 'image' | 'video' }[]>`
      select e.image_storage_key as "storageKey", 'image'::text as type
      from editorial_news e join public_news_publications publication
        on publication.origin = 'editorial' and publication.public_id = e.public_id
      where e.public_id = ${newsId} and e.public_id = ${mediaId}
        and e.image_storage_key is not null
      union all
      select pm.storage_key as "storageKey", pm.media_type::text as type
      from post_media pm join public_news_publications publication on publication.post_id = pm.post_id
      where pm.id = ${mediaId} and publication.origin = 'community' and publication.public_id = ${newsId}`;
    if (!row) throw new HttpException({ code: 'PUBLIC_NEWS_NOT_FOUND' }, 404);
    return this.storage.getObject(row.storageKey, { original: row.type === 'video' });
  }

  async sitemapIndex() {
    return this.database.sql<{ month: string; pages: number }[]>`
      select to_char(published_at at time zone 'UTC', 'YYYY-MM') as month,
        ceil(count(*)::numeric / ${publicNewsSitemapPageSize})::int as pages
      from public_news_publications
      group by 1
      order by 1 desc`;
  }

  async sitemapEntries(range?: { month: string; page: number }) {
    const sql = this.database.sql;
    const start = range ? `${range.month}-01T00:00:00Z` : null;
    const rows = await sql<
      { slug: string; title: string; publishedAt: Date | string; updatedAt: Date | string }[]
    >`
      select publication.slug, coalesce(e.title, r.title) as title,
        publication.published_at as "publishedAt", publication.updated_at as "updatedAt"
      from public_news_publications publication
      left join editorial_news e on publication.origin = 'editorial' and e.public_id = publication.public_id
      left join local_news n on publication.origin = 'community' and n.public_id = publication.public_id
      left join local_news_revisions r on r.news_id = n.id and r.revision = n.published_revision
      where ${
        start
          ? sql`publication.published_at >= ${start}::timestamptz
            and publication.published_at < ((${start}::timestamptz at time zone 'UTC') + interval '1 month') at time zone 'UTC'`
          : sql`publication.published_at >= now() - interval '48 hours' and publication.published_at <= now()`
      }
      order by publication.published_at desc, publication.slug desc
      limit ${publicNewsSitemapPageSize} offset ${range ? (range.page - 1) * publicNewsSitemapPageSize : 0}`;
    return rows.map((row) => ({
      ...row,
      publishedAt: new Date(row.publishedAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    }));
  }
}
