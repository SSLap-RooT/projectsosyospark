import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type {
  EditorialAiSettings,
  EditorialAiSettingsUpdate,
  EditorialModelCatalogRequest,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { normalizeUsername } from '../auth/lib/normalize-username.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { editorialError } from './editorial-error.js';
import {
  assertEditorialEndpointAllowed,
  normalizeEditorialEndpoint,
  type EditorialProvider,
} from './editorial-provider.js';
import { sourceHosts } from './editorial-source.js';

type SettingsRow = {
  enabled: boolean;
  encrypted_key: string | null;
  api_base_url: string;
  text_model: string;
  image_model: string;
  rules: string;
  source_hosts: string[] | null;
  publisher_user_id: string | null;
  username: string | null;
  version: number;
};

export type EditorialConnection = EditorialProvider & {
  textModel: string;
  imageModel: string;
  rules: string[];
  sourceHosts: ReadonlySet<string>;
};

export type EditorialGeneration = EditorialConnection & {
  publisherUserId: string;
  version: number;
};

@Injectable()
export class EditorialSettingsService {
  private readonly defaultHosts: ReadonlySet<string>;
  private readonly trustedEndpoints = new Set<string>();
  private readonly secretKey: Buffer;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) env: ApiEnv,
  ) {
    this.defaultHosts = sourceHosts(env.NEWS_IMPORT_HOSTS);
    for (const endpoint of (env.NEWS_AI_TRUSTED_PRIVATE_ENDPOINTS ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)) {
      this.trustedEndpoints.add(normalizeEditorialEndpoint(endpoint));
    }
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
      const endpoint = normalizeEditorialEndpoint(input.apiBaseUrl ?? previous.api_base_url);
      assertEditorialEndpointAllowed(endpoint, this.trustedEndpoints.has(endpoint));
      if (
        endpoint !== previous.api_base_url &&
        previous.encrypted_key &&
        input.apiKey === undefined
      ) {
        throw editorialError('EDITORIAL_ENDPOINT_KEY_REQUIRED', 409);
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
      await sql`update editorial_ai_settings set enabled = ${input.enabled}, encrypted_key = ${key}, api_base_url = ${endpoint},
        text_model = ${input.textModel}, image_model = ${input.imageModel}, rules = ${input.rules},
        source_hosts = ${sql.array(hosts)}::text[],
        publisher_user_id = ${publisher?.id ?? null}, version = version + 1, updated_at = now()
        where id = 1`;
      await sql`insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${actor}, 'news.editorial_settings', 'editorial_news', ${publisher?.id ?? actor},
          ${JSON.stringify({ enabled: input.enabled, version: previous.version + 1, keyChanged: input.apiKey !== undefined, endpointChanged: previous.api_base_url !== endpoint })}::jsonb,
          ${auditScopeColumns(sql, actor)})`;
      return this.dto(await this.row(sql));
    });
  }

  async generation(): Promise<EditorialGeneration> {
    const row = await this.row(this.database.sql);
    if (!row.enabled) throw editorialError('EDITORIAL_AI_DISABLED', 409);
    if (!row.publisher_user_id) {
      throw editorialError('EDITORIAL_IMPORT_NOT_CONFIGURED', 409);
    }
    return {
      ...this.connection(row),
      publisherUserId: row.publisher_user_id,
      version: row.version,
    };
  }

  async connectionForTest(actor: string, version: number) {
    await requireSuperAdmin(this.database, actor);
    const row = await this.row(this.database.sql);
    if (row.version !== version) throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
    return this.connection(row);
  }

  async catalogConnection(actor: string, input: EditorialModelCatalogRequest) {
    await requireSuperAdmin(this.database, actor);
    const row = await this.row(this.database.sql);
    if (row.version !== input.expectedVersion)
      throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
    const apiBaseUrl = normalizeEditorialEndpoint(input.apiBaseUrl);
    const trustedPrivate = this.trustedEndpoints.has(apiBaseUrl);
    assertEditorialEndpointAllowed(apiBaseUrl, trustedPrivate);
    if (!input.apiKey && apiBaseUrl !== row.api_base_url && row.encrypted_key)
      throw editorialError('EDITORIAL_ENDPOINT_KEY_REQUIRED', 409);
    const apiKey =
      input.apiKey ?? (row.encrypted_key ? this.decrypt(row.encrypted_key) : undefined);
    if (!apiKey) throw editorialError('EDITORIAL_MODEL_CATALOG_KEY_REQUIRED', 422);
    return {
      apiKey,
      apiBaseUrl,
      trustedPrivate,
      textModel: input.textModel ?? row.text_model,
      imageModel: input.imageModel ?? row.image_model,
    };
  }

  async agentConnection(
    hosts: ReadonlySet<string>,
    sql: DatabaseClient['sql'] | TransactionSql = this.database.sql,
  ) {
    const row = await this.row(sql);
    if (!row.encrypted_key) throw editorialError('EDITORIAL_AGENT_PROVIDER_REQUIRED', 409);
    return { ...this.connection(row, hosts), version: row.version };
  }

  async assertAgentConnection(sql: TransactionSql, version: number) {
    const [current] = await sql`select 1 from editorial_ai_settings
      where id = 1 and version = ${version} and encrypted_key is not null for share`;
    if (!current) throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
  }

  private connection(
    row: SettingsRow,
    hosts: ReadonlySet<string> = new Set(row.source_hosts ?? this.defaultHosts),
  ): EditorialConnection {
    if (!row.encrypted_key || !hosts.size)
      throw editorialError('EDITORIAL_IMPORT_NOT_CONFIGURED', 409);
    const endpoint = normalizeEditorialEndpoint(row.api_base_url);
    const trustedPrivate = this.trustedEndpoints.has(endpoint);
    assertEditorialEndpointAllowed(endpoint, trustedPrivate);
    return {
      apiKey: this.decrypt(row.encrypted_key),
      apiBaseUrl: endpoint,
      trustedPrivate,
      textModel: row.text_model,
      imageModel: row.image_model,
      rules: row.rules
        .split(/\r?\n/)
        .map((rule) => rule.trim())
        .filter(Boolean),
      sourceHosts: hosts,
    };
  }

  private decrypt(key: string) {
    const [version, iv, tag, payload] = key.split(':');
    try {
      if (version !== 'v1' || !iv || !tag || !payload) throw new Error();
      const decipher = createDecipheriv('aes-256-gcm', this.secretKey, Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([
        decipher.update(Buffer.from(payload, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw editorialError('EDITORIAL_KEY_UNREADABLE', 409);
    }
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
      apiBaseUrl: row.api_base_url,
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
