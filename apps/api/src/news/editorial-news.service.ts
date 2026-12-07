import { Inject, Injectable } from '@nestjs/common';
import {
  editorialArticleSchema,
  editorialAiTestResultSchema,
  type EditorialAiTestRequest,
  type EditorialArticle,
  type EditorialImport,
  type EditorialText,
  type EditorialUpdate,
} from '@sosyospark/contracts';
import {
  slugifyLocationName,
  type DatabaseClient,
  type TransactionSql,
} from '@sosyospark/database';
import { randomUUID } from 'node:crypto';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import type { OptimizedPlatformImage } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import {
  checkEditorialRules,
  preflightEditorialModels,
  prepareEditorialArticle,
  prepareEditorialImage,
} from './editorial-ai.js';
import { EditorialAgentsService, type EditorialAgentRow } from './editorial-agents.service.js';
import { editorialDiagnostic, editorialError } from './editorial-error.js';
import {
  EditorialSettingsService,
  type EditorialGeneration,
} from './editorial-settings.service.js';
import { approvedSource, fetchEditorialSource, type EditorialSource } from './editorial-source.js';
import {
  editorialStory,
  editorialStorySignature,
  matchesEditorialStory,
  type EditorialStory,
  type EditorialStorySignature,
} from './editorial-story.js';

type EditorialRow = Omit<EditorialArticle, 'publishedAt' | 'updatedAt'> & {
  publishedAt: Date | string | null;
  updatedAt: Date | string;
  hasImage: boolean;
};
type Draft = {
  id: string;
  province_id: string;
  district_id: string | null;
  agent_id: string | null;
  post_id: string | null;
  source_url: string;
  status: EditorialArticle['status'];
  published_at: Date | string | null;
  image_storage_key: string | null;
  image_generated: boolean;
  image_width: number | null;
  image_height: number | null;
  image_size_bytes: number | null;
  version: number;
};

function dto(row: EditorialRow): EditorialArticle {
  return editorialArticleSchema.parse({
    ...row,
    publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : null,
    updatedAt: new Date(row.updatedAt).toISOString(),
    imageUrl: row.hasImage ? `/api/v1/admin/editorial-news/${row.publicId}/image` : null,
  });
}

@Injectable()
export class EditorialNewsService {
  private importing = false;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(EditorialSettingsService) private readonly settings: EditorialSettingsService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(EditorialAgentsService) private readonly agents: EditorialAgentsService,
  ) {}

  private get projection() {
    return this.database.sql`
      n.public_id as "publicId", n.slug, p.slug as "provinceSlug", p.name as "provinceName", d.name as "districtName",
      n.category, n.title, n.summary, n.body, n.source_name as "sourceName", n.source_url as "sourceUrl",
      n.published_at as "publishedAt", n.updated_at as "updatedAt", n.status, n.version,
      (n.image_storage_key is not null) as "hasImage",
      (n.image_storage_key is not null and n.image_generated) as "imageGenerated",
      publisher.username as "publisherUsername"`;
  }

  async list(actor: string, cursor?: string) {
    const config = await this.settings.settings(actor);
    const sql = this.database.sql;
    const rows = await sql<EditorialRow[]>`
      select ${this.projection}
      from editorial_news n join provinces p on p.id = n.province_id
      left join districts d on d.id = n.district_id
      left join posts post on post.id = n.post_id left join user_profiles publisher on publisher.user_id = post.author_user_id
      where ${
        cursor
          ? sql`(n.created_at, n.public_id) < (
        select created_at, public_id from editorial_news where public_id = ${cursor}
      )`
          : sql`true`
      }
      order by n.created_at desc, n.public_id desc limit 21`;
    return {
      configured: Boolean(
        config.enabled && config.hasApiKey && config.publisherUsername && config.sourceHosts.length,
      ),
      items: rows.slice(0, 20).map(dto),
      nextCursor: rows.length > 20 ? rows[19]!.publicId : null,
    };
  }

  async testConnection(actor: string, input: EditorialAiTestRequest) {
    const config = await this.settings.connectionForTest(actor, input.expectedVersion);
    await this.rateLimit.assertUserAction(actor, 'editorial.test', 6, 3600);
    const attempt = await (async () => {
      let stage: 'source' | 'text' = 'source';
      try {
        const initial = approvedSource(input.sourceUrl, config.sourceHosts);
        stage = 'text';
        await preflightEditorialModels(config);
        stage = 'source';
        const source = await fetchEditorialSource(initial, config.sourceHosts);
        stage = 'text';
        return await prepareEditorialArticle(config, source);
      } catch (cause) {
        const error = editorialDiagnostic(cause, stage);
        if (!error) throw cause;
        return { error };
      }
    })();
    await this.settings.connectionForTest(actor, input.expectedVersion);
    if ('error' in attempt) return attempt;
    const { article, image } = attempt;
    return editorialAiTestResultSchema.parse({
      ...article,
      textModel: config.textModel,
      imageModel: config.imageModel,
      rulesChecked: config.rules.length,
      imageUrl: `data:image/webp;base64,${image.webp.toString('base64')}`,
    });
  }

  async import(actor: string, input: EditorialImport): Promise<EditorialArticle> {
    await requireSuperAdmin(this.database, actor);
    const config = await this.settings.generation({
      requireEnabled: input.publish || !input.manual,
    });
    const initial = approvedSource(input.sourceUrl, config.sourceHosts);
    const [province] = await this.database
      .sql`select id from provinces where id = ${input.provinceId}`;
    if (!province) throw editorialError('EDITORIAL_PROVINCE_NOT_FOUND', 404);
    await this.assertNewSource(input.provinceId, initial.href);
    await this.rateLimit.assertUserAction(actor, 'editorial.import', 12, 3600);
    const source = await fetchEditorialSource(initial, config.sourceHosts);
    return this.saveGenerated(actor, input, config, source);
  }

  async publishAutomatically(agent: EditorialAgentRow, source: EditorialSource, publishedAt: Date) {
    if (
      !agent.enabled ||
      !agent.activated_at ||
      publishedAt <= new Date(agent.activated_at) ||
      publishedAt.getTime() > Date.now() ||
      !Number.isFinite(publishedAt.getTime())
    ) {
      throw editorialError('EDITORIAL_AGENT_ARTICLE_NOT_NEW');
    }
    const config = await this.agents.generation(agent);
    await requireSuperAdmin(this.database, agent.actor_user_id);
    return this.saveGenerated(
      agent.actor_user_id,
      { provinceId: agent.province_id, category: agent.category, publish: true },
      config,
      source,
      { row: agent, publishedAt },
    );
  }

  private async saveGenerated(
    actor: string,
    input: Pick<EditorialImport, 'provinceId' | 'category' | 'publish' | 'manual'>,
    config: EditorialGeneration,
    source: EditorialSource,
    automatic?: { row: EditorialAgentRow; publishedAt: Date },
  ) {
    await this.assertNewSource(input.provinceId, source.url);
    const story = editorialStory(source, automatic?.publishedAt);
    await this.assertNewStory(this.database.sql, story, input.provinceId);
    if (this.importing) throw editorialError('EDITORIAL_IMPORT_BUSY', 429);
    this.importing = true;
    let imageKey: string | undefined;
    try {
      if (automatic) await preflightEditorialModels(config);
      const { article, image } = await prepareEditorialArticle(config, source);
      const publicId = randomUUID();
      const slug = `${slugifyLocationName(article.title).slice(0, 125).replace(/-+$/, '') || 'haber'}-${publicId}`;
      imageKey = `editorial-news/${publicId}/${randomUUID()}.webp`;
      await this.storage.putObject({ key: imageKey, body: image.webp, mimeType: 'image/webp' });
      await requireSuperAdmin(this.database, actor);
      const key = imageKey;
      await this.database.sql.begin(async (sql) => {
        if (automatic) await this.agents.assertCurrent(sql, automatic.row, config);
        else
          await this.settings.assertCurrent(sql, config, {
            requireEnabled: input.publish || !input.manual,
          });
        if (input.publish) await this.reserveStoryPublication(sql, story, input.provinceId);
        const [created] = await sql<Draft[]>`
          insert into editorial_news
            (public_id, slug, province_id, source_url, source_name, category, title, summary, body,
             image_storage_key, image_generated, image_width, image_height, image_size_bytes, ai_settings_version,
             status, published_at, created_by_user_id, updated_by_user_id, district_id, agent_id,
             source_published_at, source_story_signature, source_story_hash)
          values (${publicId}, ${slug}, ${input.provinceId}, ${source.url}, ${source.name}, ${input.category},
            ${article.title}, ${article.summary}, ${article.body}, ${key}, ${Boolean(config.imageModel)}, ${image.width}, ${image.height},
            ${image.webp.length}, ${config.version}, ${input.publish ? 'published' : 'draft'},
            case when ${input.publish} then now() else null end, ${actor}, ${actor}, ${automatic?.row.district_id ?? null},
            ${automatic?.row.id ?? null}, ${story.date?.toISOString() ?? null},
            ${JSON.stringify(story.signature)}::jsonb, ${story.bodyHash})
          on conflict (province_id, source_url) do nothing returning *`;
        if (!created) throw editorialError('EDITORIAL_SOURCE_ALREADY_IMPORTED', 409);
        if (input.publish) await this.publish(sql, created, config, article);
        await this.record(
          sql,
          actor,
          publicId,
          automatic ? 'auto_publish' : input.publish ? 'publish' : 'create_draft',
        );
      });
      return this.byId(publicId);
    } catch (error) {
      if (imageKey) await this.cleanUnusedImage(imageKey).catch(() => undefined);
      throw error;
    } finally {
      this.importing = false;
    }
  }

  async update(actor: string, publicId: string, input: EditorialUpdate): Promise<EditorialArticle> {
    await requireSuperAdmin(this.database, actor);
    const [preview] = await this.database.sql<
      Draft[]
    >`select * from editorial_news where public_id = ${publicId}`;
    if (!preview) throw editorialError('EDITORIAL_NOT_FOUND', 404);
    if (preview.version !== input.expectedVersion)
      throw editorialError('EDITORIAL_UPDATE_CONFLICT', 409);
    let config: EditorialGeneration | undefined;
    let agent: EditorialAgentRow | undefined;
    let image: OptimizedPlatformImage | undefined;
    let imageKey: string | undefined;
    let story: EditorialStory | undefined;
    try {
      if (input.status === 'published') {
        if (preview.agent_id) agent = await this.agents.lookup(preview.agent_id);
        config = agent
          ? await this.agents.generation(agent)
          : await this.settings.generation({ requireEnabled: !input.manual });
        await this.rateLimit.assertUserAction(actor, 'editorial.review', 20, 3600);
        const source = await fetchEditorialSource(
          approvedSource(preview.source_url, config.sourceHosts),
          config.sourceHosts,
        );
        if (!preview.published_at) {
          story = editorialStory(source);
          await this.assertNewStory(this.database.sql, story, preview.province_id, preview.id);
        }
        const article = { title: input.title, summary: input.summary, body: input.body };
        if (preview.image_storage_key && preview.image_size_bytes) {
          const { file } = await this.storage.getObject(preview.image_storage_key);
          const chunks: Buffer[] = [];
          let bytes = 0;
          for await (const chunk of file.getStream()) {
            const part = Buffer.from(chunk);
            bytes += part.length;
            if (bytes > preview.image_size_bytes)
              throw editorialError('EDITORIAL_IMAGE_UNAVAILABLE', 502);
            chunks.push(part);
          }
          if (bytes !== preview.image_size_bytes)
            throw editorialError('EDITORIAL_IMAGE_UNAVAILABLE', 502);
          await checkEditorialRules(
            config,
            source,
            article,
            Buffer.concat(chunks, bytes),
            preview.image_generated,
          );
        } else {
          image = await prepareEditorialImage(config, source, article);
          imageKey = `editorial-news/${publicId}/${randomUUID()}.webp`;
          await this.storage.putObject({
            key: imageKey,
            body: image.webp,
            mimeType: 'image/webp',
          });
        }
        await requireSuperAdmin(this.database, actor);
      }
      await this.database.sql.begin(async (sql) => {
        if (config) {
          if (agent) await this.agents.assertCurrent(sql, agent, config, false);
          else await this.settings.assertCurrent(sql, config, { requireEnabled: !input.manual });
        }
        if (story) await this.reserveStoryPublication(sql, story, preview.province_id, preview.id);
        const [current] = await sql<
          Draft[]
        >`select * from editorial_news where id = ${preview.id} for update`;
        if (!current || current.version !== input.expectedVersion)
          throw editorialError('EDITORIAL_UPDATE_CONFLICT', 409);
        if (config)
          await this.publish(
            sql,
            imageKey && image
              ? {
                  ...current,
                  image_storage_key: imageKey,
                  image_width: image.width,
                  image_height: image.height,
                  image_size_bytes: image.webp.length,
                }
              : current,
            config,
            input,
          );
        if (input.status !== 'published' && current.post_id) {
          await sql`update posts set status = 'deleted', deleted_at = now(), updated_at = now()
          where id = ${current.post_id} and status = 'published'`;
        }
        await sql`update editorial_news set title = ${input.title}, summary = ${input.summary}, body = ${input.body},
        category = ${input.category}, status = ${input.status}, updated_at = now(), updated_by_user_id = ${actor},
        version = version + 1, ai_settings_version = coalesce(${config?.version ?? null}::integer, ai_settings_version),
        image_storage_key = coalesce(${imageKey ?? null}::text, image_storage_key),
        image_generated = coalesce(${image ? Boolean(config?.imageModel) : null}::boolean, image_generated),
        image_width = coalesce(${image?.width ?? null}::integer, image_width),
        image_height = coalesce(${image?.height ?? null}::integer, image_height),
        image_size_bytes = coalesce(${image?.webp.length ?? null}::integer, image_size_bytes),
        published_at = case when ${input.status} = 'published' then coalesce(published_at, now()) else published_at end,
        source_published_at = coalesce(${story?.date?.toISOString() ?? null}::timestamptz, source_published_at),
        source_story_signature = coalesce(${story ? JSON.stringify(story.signature) : null}::jsonb, source_story_signature),
        source_story_hash = coalesce(${story?.bodyHash ?? null}::text, source_story_hash)
        where id = ${current.id}`;
        await this.record(
          sql,
          actor,
          publicId,
          input.status === 'published'
            ? 'publish'
            : input.status === 'withdrawn'
              ? 'withdraw'
              : 'edit_draft',
        );
      });
      return this.byId(publicId);
    } catch (error) {
      if (imageKey) await this.cleanUnusedImage(imageKey).catch(() => undefined);
      throw error;
    }
  }

  async image(actor: string, publicId: string) {
    await requireSuperAdmin(this.database, actor);
    const [row] = await this.database.sql<{ image_storage_key: string }[]>`
      select image_storage_key from editorial_news where public_id = ${publicId} and image_storage_key is not null`;
    if (!row) throw editorialError('EDITORIAL_NOT_FOUND', 404);
    return this.storage.getObject(row.image_storage_key);
  }

  private async publish(
    sql: TransactionSql,
    draft: Draft,
    config: EditorialGeneration,
    article: EditorialText,
  ) {
    const headline = `${article.title}\n\n`;
    const body =
      headline +
      Array.from(article.body)
        .slice(0, 2000 - Array.from(headline).length)
        .join('');
    if (draft.post_id) {
      const [post] = await sql<{ author_user_id: string; status: string }[]>`
        select author_user_id, status from posts where id = ${draft.post_id} for update`;
      if (
        !post ||
        post.status === 'hidden' ||
        (draft.status === 'published' && post.status !== 'published')
      ) {
        throw editorialError('EDITORIAL_POST_UNAVAILABLE', 409);
      }
      await this.settings.assertPublisher(sql, post.author_user_id);
      await sql`update posts set body = ${body}, status = 'published', deleted_at = null, edited_at = now(), updated_at = now()
        where id = ${draft.post_id}`;
      return;
    }
    await this.settings.assertPublisher(sql, config.publisherUserId);
    const [post] = await sql<
      { id: string }[]
    >`insert into posts (author_user_id, province_id, district_id, scope, visibility, body)
      values (${config.publisherUserId}, ${draft.province_id}, ${draft.district_id},
        ${draft.district_id ? 'district' : 'province'}, 'same_city', ${body}) returning id`;
    if (!post) throw editorialError('EDITORIAL_POST_UNAVAILABLE', 409);
    await sql`insert into post_media (post_id, storage_key, media_type, mime_type, width, height, size_bytes, position)
      values (${post.id}, ${draft.image_storage_key}, 'image', 'image/webp', ${draft.image_width}, ${draft.image_height}, ${draft.image_size_bytes}, 0)`;
    await sql`update editorial_news set post_id = ${post.id} where id = ${draft.id}`;
  }

  private async assertNewSource(provinceId: string, url: string) {
    const [row] = await this.database.sql`
      select 1 from editorial_news where province_id = ${provinceId} and source_url = ${url}`;
    if (row) throw editorialError('EDITORIAL_SOURCE_ALREADY_IMPORTED', 409);
  }

  private async assertNewStory(
    sql: DatabaseClient['sql'] | TransactionSql,
    story: EditorialStory,
    provinceId: string,
    excludeId?: string,
  ) {
    const date = story.reference.toISOString();
    const candidates = await sql<
      {
        exact: boolean;
        signature: EditorialStorySignature | null;
        sameProvince: boolean;
        title: string;
        body: string;
      }[]
    >`
      select source_url = ${story.url} or coalesce(source_story_hash = ${story.bodyHash}, false) as exact,
        source_story_signature as signature, province_id = ${provinceId} as "sameProvince", title, body
      from editorial_news
      where published_at is not null
        ${excludeId ? sql`and id <> ${excludeId}` : sql``}
        and (
          source_url = ${story.url} or source_story_hash = ${story.bodyHash}
          or coalesce(source_published_at, published_at)
            between ${date}::timestamptz - interval '72 hours'
                and ${date}::timestamptz + interval '72 hours'
        )`;
    if (
      candidates.some(
        ({ exact, signature, sameProvince, title, body }) =>
          exact ||
          matchesEditorialStory(
            story.signature,
            signature ?? editorialStorySignature(title, body),
            !sameProvince,
          ),
      )
    ) {
      throw editorialError('EDITORIAL_STORY_ALREADY_PUBLISHED', 409, { stage: 'source' });
    }
  }

  private async reserveStoryPublication(
    sql: TransactionSql,
    story: EditorialStory,
    provinceId: string,
    excludeId?: string,
  ) {
    // Different source URLs can describe the same event, so serialize the database check and publish.
    await sql`select pg_advisory_xact_lock(hashtextextended('editorial-story-publication', 0))`;
    await this.assertNewStory(sql, story, provinceId, excludeId);
  }

  private async cleanUnusedImage(key: string) {
    const [retained] = await this.database
      .sql`select 1 from editorial_news where image_storage_key = ${key}`;
    if (!retained) await this.storage.deleteObject(key);
  }

  private async record(sql: TransactionSql, actor: string, publicId: string, action: string) {
    await sql`insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
      values (${actor}, ${`news.editorial_${action}`}, 'editorial_news', ${publicId}, '{}'::jsonb, ${auditScopeColumns(sql, actor)})`;
  }

  private async byId(publicId: string): Promise<EditorialArticle> {
    const [row] = await this.database.sql<EditorialRow[]>`
      select ${this.projection} from editorial_news n join provinces p on p.id = n.province_id
      left join districts d on d.id = n.district_id
      left join posts post on post.id = n.post_id left join user_profiles publisher on publisher.user_id = post.author_user_id
      where n.public_id = ${publicId}`;
    if (!row) throw editorialError('EDITORIAL_NOT_FOUND', 404);
    return dto(row);
  }
}
