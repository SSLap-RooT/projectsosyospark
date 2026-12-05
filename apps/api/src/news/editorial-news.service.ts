import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import {
  editorialArticleSchema,
  type EditorialArticle,
  type EditorialImport,
  type EditorialUpdate,
} from '@sosyospark/contracts';
import { slugifyLocationName, type DatabaseClient } from '@sosyospark/database';
import { randomUUID } from 'node:crypto';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { prepareEditorialText } from './editorial-ai.js';
import { approvedSource, fetchEditorialSource, sourceHosts } from './editorial-source.js';

type EditorialRow = Omit<EditorialArticle, 'publishedAt' | 'updatedAt'> & {
  publishedAt: Date | string | null;
  updatedAt: Date | string;
};

function dto(row: EditorialRow): EditorialArticle {
  return editorialArticleSchema.parse({
    ...row,
    publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : null,
    updatedAt: new Date(row.updatedAt).toISOString(),
  });
}

@Injectable()
export class EditorialNewsService {
  private readonly hosts: ReadonlySet<string>;
  private importing = false;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {
    this.hosts = sourceHosts(env.NEWS_IMPORT_HOSTS);
  }

  private get projection() {
    return this.database.sql`
      n.public_id as "publicId", n.slug, p.slug as "provinceSlug", p.name as "provinceName",
      n.category, n.title, n.summary, n.body, n.source_name as "sourceName", n.source_url as "sourceUrl",
      n.published_at as "publishedAt", n.updated_at as "updatedAt", n.status, n.version`;
  }

  async list(actor: string, cursor?: string) {
    await requireSuperAdmin(this.database, actor);
    const sql = this.database.sql;
    const rows = await sql<EditorialRow[]>`
      select ${this.projection}
      from editorial_news n join provinces p on p.id = n.province_id
      where ${
        cursor
          ? sql`(n.created_at, n.public_id) < (
        select created_at, public_id from editorial_news where public_id = ${cursor}
      )`
          : sql`true`
      }
      order by n.created_at desc, n.public_id desc limit 21`;
    return {
      configured: Boolean(this.env.OPENAI_API_KEY && this.hosts.size),
      items: rows.slice(0, 20).map(dto),
      nextCursor: rows.length > 20 ? rows[19]!.publicId : null,
    };
  }

  async import(actor: string, input: EditorialImport): Promise<EditorialArticle> {
    await requireSuperAdmin(this.database, actor);
    const key = this.env.OPENAI_API_KEY;
    if (!key || !this.hosts.size) {
      throw new HttpException({ code: 'EDITORIAL_IMPORT_NOT_CONFIGURED' }, 503);
    }
    const initial = approvedSource(input.sourceUrl, this.hosts);
    const sql = this.database.sql;
    const [province] = await sql`select id from provinces where id = ${input.provinceId}`;
    if (!province) throw new HttpException({ code: 'EDITORIAL_PROVINCE_NOT_FOUND' }, 404);
    if (await this.bySource(input.provinceId, initial.href)) {
      throw new HttpException({ code: 'EDITORIAL_SOURCE_ALREADY_IMPORTED' }, 409);
    }
    if (this.importing) throw new HttpException({ code: 'EDITORIAL_IMPORT_BUSY' }, 429);
    this.importing = true;
    try {
      await this.rateLimit.assertUserAction(actor, 'editorial.import', 12, 3600);
      const source = await fetchEditorialSource(initial, this.hosts);
      if (initial.href !== source.url && (await this.bySource(input.provinceId, source.url))) {
        throw new HttpException({ code: 'EDITORIAL_SOURCE_ALREADY_IMPORTED' }, 409);
      }
      const article = await prepareEditorialText(key, this.env.OPENAI_NEWS_MODEL, source);
      const publicId = randomUUID();
      const slug = `${slugifyLocationName(article.title).slice(0, 125).replace(/-+$/, '') || 'haber'}-${publicId}`;
      await requireSuperAdmin(this.database, actor);
      const [created] = await sql`
        insert into editorial_news
          (public_id, slug, province_id, source_url, source_name, category, title, summary, body,
           status, published_at, created_by_user_id, updated_by_user_id)
        values
          (${publicId}, ${slug}, ${input.provinceId}, ${source.url}, ${source.name}, ${input.category},
           ${article.title}, ${article.summary}, ${article.body}, ${input.publish ? 'published' : 'draft'},
           case when ${input.publish} then now() else null end, ${actor}, ${actor})
        on conflict (province_id, source_url) do nothing returning public_id`;
      if (!created) throw new HttpException({ code: 'EDITORIAL_SOURCE_ALREADY_IMPORTED' }, 409);
      return this.byId(publicId);
    } finally {
      this.importing = false;
    }
  }

  async update(actor: string, publicId: string, input: EditorialUpdate): Promise<EditorialArticle> {
    await requireSuperAdmin(this.database, actor);
    const [updated] = await this.database.sql`
      update editorial_news
      set title = ${input.title}, summary = ${input.summary}, body = ${input.body},
          category = ${input.category}, status = ${input.status}, updated_at = now(),
          updated_by_user_id = ${actor}, version = version + 1,
          published_at = case when ${input.status} = 'published' then coalesce(published_at, now()) else published_at end
      where public_id = ${publicId} and version = ${input.expectedVersion}
      returning public_id`;
    if (!updated) {
      await this.byId(publicId);
      throw new HttpException({ code: 'EDITORIAL_UPDATE_CONFLICT' }, 409);
    }
    return this.byId(publicId);
  }

  private async bySource(provinceId: string, url: string) {
    const [row] = await this.database.sql`
      select public_id from editorial_news where province_id = ${provinceId} and source_url = ${url}`;
    return row;
  }

  private async byId(publicId: string): Promise<EditorialArticle> {
    const [row] = await this.database.sql<EditorialRow[]>`
      select ${this.projection} from editorial_news n join provinces p on p.id = n.province_id
      where n.public_id = ${publicId}`;
    if (!row) throw new HttpException({ code: 'EDITORIAL_NOT_FOUND' }, 404);
    return dto(row);
  }
}
