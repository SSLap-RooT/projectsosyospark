import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { PublicNewsCard, PublicNewsQuery } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

type HeadlineRow = Omit<PublicNewsCard, 'publishedAt' | 'updatedAt' | 'imageUrl'> & {
  body: string;
  coverId: string | null;
  editorialImageId: string | null;
  postId: string | null;
  publishedAt: Date | string;
  updatedAt: Date | string;
};

function mediaUrl(slug: string, id: string) {
  return `/api/v1/public/news/${slug}/media/${id}`;
}

function headline(row: HeadlineRow): PublicNewsCard {
  const { coverId, editorialImageId, postId: _postId, body: _body, ...card } = row;
  return {
    ...card,
    imageUrl: editorialImageId
      ? mediaUrl(editorialImageId, editorialImageId)
      : coverId
        ? mediaUrl(row.slug, coverId)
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

  private get publicCommunity() {
    return this.database.sql`
      from local_news n
      join local_news_revisions r on r.news_id = n.id and r.revision = n.published_revision
      join local_news_revisions latest on latest.news_id = n.id and latest.revision = n.current_revision
      join posts post on post.id = n.post_id
      join users author on author.id = n.author_user_id and author.status = 'active'
      join provinces p on p.id = n.province_id
      join districts d on d.id = n.district_id
      where r.public_archive and latest.public_archive and n.status <> 'removed'
        and post.status = 'published'`;
  }

  private async headlines(query: PublicNewsQuery, slug?: string) {
    const sql = this.database.sql;
    const region = query.province ? sql`and p.slug = ${query.province}` : sql``;
    const timestamp = query.before ?? null;
    const after = query.beforeSlug ?? null;
    return sql<HeadlineRow[]>`
      select chosen.*, picture.id as "coverId"
      from (
        select * from (
          select e.slug, e.title, e.summary, e.body, e.category, p.slug as "provinceSlug",
            p.name as "provinceName", d.name as "districtName", e.source_name as "sourceName",
            e.source_url as "sourceUrl", date_trunc('milliseconds', e.published_at) as "publishedAt",
            e.updated_at as "updatedAt", null::uuid as "postId",
            case when e.image_storage_key is not null then e.public_id end as "editorialImageId",
            e.image_generated as "imageGenerated",
            publisher.username as "publisherUsername"
          from editorial_news e join provinces p on p.id = e.province_id
          left join districts d on d.id = e.district_id
          left join posts editorial_post on editorial_post.id = e.post_id
          left join user_profiles publisher on publisher.user_id = editorial_post.author_user_id
          where e.status = 'published' and e.published_at is not null
            and (e.post_id is null or editorial_post.status = 'published')
            ${region}
            ${query.category ? sql`and e.category = ${query.category}` : sql``}
            ${slug ? sql`and e.slug = ${slug}` : sql``}
          union all
          select n.public_id::text, r.title, left(r.body, 240), r.body, r.category,
            p.slug, p.name, d.name, 'SosyoSpark', null,
            date_trunc('milliseconds', coalesce(post.published_at, n.created_at)),
            coalesce(post.edited_at, post.published_at, n.created_at), post.id, null::uuid, false, null::text
          ${this.publicCommunity}
            ${region}
            ${query.category ? sql`and r.category = ${query.category}` : sql``}
            ${
              slug && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(slug)
                ? sql`and n.public_id = ${slug}::uuid`
                : slug
                  ? sql`and false`
                  : sql``
            }
        ) entries
        where (${timestamp}::timestamptz is null or ("publishedAt", slug) < (${timestamp}::timestamptz, ${after}::text))
        order by "publishedAt" desc, slug desc limit ${query.limit + 1}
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
      from post_media m where m.post_id in (
        select post.id ${this.publicCommunity} and n.public_id = ${row.slug}::uuid
      )
      order by m.position`
      : [];
    const card = headline(row);
    return {
      ...card,
      body: row.body,
      media:
        row.editorialImageId && card.imageUrl
          ? [{ type: 'image' as const, url: card.imageUrl }]
          : media.map((item) => ({ type: item.type, url: mediaUrl(slug, item.id) })),
    };
  }

  async media(newsId: string, mediaId: string) {
    const sql = this.database.sql;
    const [row] = await sql<{ storageKey: string; type: 'image' | 'video' }[]>`
      select e.image_storage_key as "storageKey", 'image'::text as type
      from editorial_news e left join posts post on post.id = e.post_id
      where e.public_id = ${newsId} and e.public_id = ${mediaId} and e.status = 'published'
        and e.image_storage_key is not null and (e.post_id is null or post.status = 'published')
      union all
      select pm.storage_key as "storageKey", pm.media_type::text as type
      from post_media pm
      where pm.id = ${mediaId} and pm.post_id in (
        select post.id ${this.publicCommunity} and n.public_id = ${newsId}
      )`;
    if (!row) throw new HttpException({ code: 'PUBLIC_NEWS_NOT_FOUND' }, 404);
    return this.storage.getObject(row.storageKey, { original: row.type === 'video' });
  }
}
