import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type { EditorialAiSettings, EditorialAiSettingsUpdate } from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { normalizeUsername } from '../auth/lib/normalize-username.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { sourceHosts } from './editorial-source.js';

type SettingsRow = {
  enabled: boolean;
  encrypted_key: string | null;
  text_model: string;
  image_model: string;
  rules: string;
  source_hosts: string[] | null;
  publisher_user_id: string | null;
  username: string | null;
  version: number;
};

export type EditorialGeneration = {
  apiKey: string;
  textModel: string;
  imageModel: string;
  rules: string[];
  sourceHosts: ReadonlySet<string>;
  publisherUserId: string;
  version: number;
};

export function editorialError(code: string, status = 422) {
  return new HttpException({ code }, status);
}

@Injectable()
export class EditorialSettingsService {
  private readonly defaultHosts: ReadonlySet<string>;
  private readonly secretKey: Buffer;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) env: ApiEnv,
  ) {
    this.defaultHosts = sourceHosts(env.NEWS_IMPORT_HOSTS);
    this.secretKey = Buffer.from(
      hkdfSync(
        'sha256',
        env.NEWS_AI_ENCRYPTION_KEY ?? env.SESSION_SECRET,
        'sosyospark',
        'editorial-openrouter-credentials-v1',
        32,
      ),
    );
  }

  async settings(actor: string) {
    await requireSuperAdmin(this.database, actor);
    return this.dto(await this.row(this.database.sql));
  }

  async update(actor: string, input: EditorialAiSettingsUpdate) {
    await requireSuperAdmin(this.database, actor);
    return this.database.sql.begin(async (sql) => {
      const previous = await this.row(sql, true);
      if (input.expectedVersion !== previous.version) {
        throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
      }
      const username = input.publisherUsername && normalizeUsername(input.publisherUsername);
      const [publisher] = username
        ? await sql<{ id: string }[]>`
        select u.id from users u join user_profiles p on p.user_id = u.id
        where p.normalized_username = ${username} and u.status = 'active'
          and u.account_kind = 'member' and u.email_verified_at is not null
      `
        : [];
      if (username && !publisher) throw editorialError('EDITORIAL_PUBLISHER_NOT_FOUND');
      const key =
        input.apiKey === undefined
          ? previous.encrypted_key
          : input.apiKey
            ? this.encrypt(input.apiKey)
            : null;
      const hosts = [...new Set(input.sourceHosts)];
      if (input.enabled && (!key || !publisher || !hosts.length)) {
        throw editorialError('EDITORIAL_IMPORT_NOT_CONFIGURED', 409);
      }
      await sql`update editorial_ai_settings set enabled = ${input.enabled}, encrypted_key = ${key},
        text_model = ${input.textModel}, image_model = ${input.imageModel}, rules = ${input.rules},
        source_hosts = ${sql.array(hosts)}::text[],
        publisher_user_id = ${publisher?.id ?? null}, version = version + 1, updated_at = now()
        where id = 1`;
      await sql`insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${actor}, 'news.editorial_settings', 'editorial_news', ${publisher?.id ?? actor},
          ${JSON.stringify({ enabled: input.enabled, version: previous.version + 1, keyChanged: input.apiKey !== undefined })}::jsonb,
          ${auditScopeColumns(sql, actor)})`;
      return this.dto(await this.row(sql));
    });
  }

  async generation(): Promise<EditorialGeneration> {
    const row = await this.row(this.database.sql);
    if (!row.enabled) throw editorialError('EDITORIAL_AI_DISABLED', 409);
    const hosts = new Set(row.source_hosts ?? this.defaultHosts);
    if (!row.encrypted_key || !row.publisher_user_id || !hosts.size) {
      throw editorialError('EDITORIAL_IMPORT_NOT_CONFIGURED', 409);
    }
    const [version, iv, tag, payload] = row.encrypted_key.split(':');
    let apiKey: string;
    try {
      if (version !== 'v1' || !iv || !tag || !payload) throw new Error();
      const decipher = createDecipheriv('aes-256-gcm', this.secretKey, Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      apiKey = Buffer.concat([
        decipher.update(Buffer.from(payload, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw editorialError('EDITORIAL_KEY_UNREADABLE', 409);
    }
    return {
      apiKey,
      textModel: row.text_model,
      imageModel: row.image_model,
      rules: row.rules
        .split(/\r?\n/)
        .map((rule) => rule.trim())
        .filter(Boolean),
      sourceHosts: hosts,
      publisherUserId: row.publisher_user_id,
      version: row.version,
    };
  }

  async assertCurrent(sql: TransactionSql, generation: EditorialGeneration) {
    const [current] = await sql`select 1 from editorial_ai_settings where id = 1 and enabled
      and version = ${generation.version} and publisher_user_id = ${generation.publisherUserId} for share`;
    if (!current) throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
  }

  async assertPublisher(sql: TransactionSql, userId: string) {
    const [publisher] = await sql`select u.id from users u join user_profiles p on p.user_id = u.id
      where u.id = ${userId} and u.status = 'active' and u.account_kind = 'member'
        and u.email_verified_at is not null for share of u`;
    if (!publisher) throw editorialError('EDITORIAL_PUBLISHER_NOT_FOUND', 409);
    const [sanction] = await sql`select 1 from moderation_sanctions where target_user_id = ${userId}
      and status = 'active' and starts_at <= now() and (expires_at is null or expires_at > now())
      and (sanction_type in ('suspension','permanent_closure')
        or (sanction_type = 'temporary_restriction' and restriction_scope::text = 'posting'))`;
    if (sanction) throw editorialError('EDITORIAL_PUBLISHER_RESTRICTED', 409);
  }

  private async row(sql: DatabaseClient['sql'] | TransactionSql, lock = false) {
    const [row] = await sql<SettingsRow[]>`select s.*, p.username from editorial_ai_settings s
      left join user_profiles p on p.user_id = s.publisher_user_id where s.id = 1
      ${lock ? sql`for update of s` : sql``}`;
    if (!row) throw editorialError('EDITORIAL_IMPORT_NOT_CONFIGURED', 503);
    return row;
  }

  private dto(row: SettingsRow): EditorialAiSettings {
    return {
      enabled: row.enabled,
      hasApiKey: Boolean(row.encrypted_key),
      textModel: row.text_model,
      imageModel: row.image_model,
      rules: row.rules,
      publisherUsername: row.username,
      sourceHosts: [...(row.source_hosts ?? this.defaultHosts)],
      version: row.version,
    };
  }

  private encrypt(apiKey: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.secretKey, iv);
    const payload = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
    return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${payload.toString('base64')}`;
  }
}
