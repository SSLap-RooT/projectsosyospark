import { Inject, Injectable } from '@nestjs/common';
import {
  editorialAgentSchema,
  type EditorialAgent,
  type EditorialAgentInput,
  type EditorialAgentToggle,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { normalizeUsername } from '../auth/lib/normalize-username.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { editorialSourceHosts } from './editorial-discovery.js';
import { editorialError } from './editorial-error.js';
import {
  EditorialSettingsService,
  type EditorialGeneration,
} from './editorial-settings.service.js';
import { approvedSource } from './editorial-source.js';

export type EditorialAgentRow = {
  id: string;
  name: string;
  source_url: string;
  province_id: string;
  district_id: string | null;
  publisher_user_id: string;
  actor_user_id: string;
  category: EditorialAgent['category'];
  text_model: string;
  image_model: string;
  rules: string;
  enabled: boolean;
  activated_at: Date | string | null;
  last_scan_at: Date | string | null;
  last_published_at: Date | string | null;
  last_result: string | null;
  version: number;
};

type LabeledAgent = EditorialAgentRow & {
  province_name: string;
  district_name: string | null;
  username: string;
};

const toDto = (row: LabeledAgent) =>
  editorialAgentSchema.parse({
    id: row.id,
    name: row.name,
    sourceUrl: row.source_url,
    provinceId: row.province_id,
    provinceName: row.province_name,
    districtId: row.district_id,
    districtName: row.district_name,
    publisherUsername: row.username,
    textModel: row.text_model,
    imageModel: row.image_model,
    rules: row.rules,
    category: row.category,
    enabled: row.enabled,
    version: row.version,
    activatedAt: row.activated_at ? new Date(row.activated_at).toISOString() : null,
    lastScanAt: row.last_scan_at ? new Date(row.last_scan_at).toISOString() : null,
    lastPublishedAt: row.last_published_at ? new Date(row.last_published_at).toISOString() : null,
    lastResult: row.last_result,
  });

@Injectable()
export class EditorialAgentsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(EditorialSettingsService) private readonly settings: EditorialSettingsService,
  ) {}

  async list(actor: string) {
    await requireSuperAdmin(this.database, actor);
    return { agents: (await this.rows(this.database.sql)).map(toDto) };
  }

  private rows(sql: DatabaseClient['sql'] | TransactionSql, id?: string) {
    return sql<
      LabeledAgent[]
    >`select a.*, p.name as province_name, d.name as district_name, u.username
      from editorial_ai_agents a join provinces p on p.id = a.province_id
      left join districts d on d.id = a.district_id
      join user_profiles u on u.user_id = a.publisher_user_id
      ${id ? sql`where a.id = ${id}` : sql``}
      order by p.name, d.name nulls first, a.name, a.id`;
  }

  async save(actor: string, input: EditorialAgentInput, target?: { id: string; version: number }) {
    await requireSuperAdmin(this.database, actor);
    const initial = new URL(input.sourceUrl);
    const source = approvedSource(initial.href, editorialSourceHosts(initial));
    if (source.href.length > 2048) throw editorialError('EDITORIAL_SOURCE_UNREADABLE');
    return this.database.sql.begin(async (sql) => {
      const [area] = await sql`select 1 from provinces p where p.id = ${input.provinceId}
        and (${input.districtId}::uuid is null or exists (
          select 1 from districts d where d.id = ${input.districtId} and d.province_id = p.id))`;
      if (!area) throw editorialError('EDITORIAL_AGENT_REGION_INVALID');
      const [publisher] = await sql<{ user_id: string }[]>`select user_id from user_profiles
        where normalized_username = ${normalizeUsername(input.publisherUsername)}`;
      if (!publisher) throw editorialError('EDITORIAL_PUBLISHER_NOT_FOUND');
      await this.assertPublisherRegion(sql, publisher.user_id, input.provinceId, input.districtId);
      let id: string;
      if (target) {
        const [updated] = await sql<{ id: string }[]>`update editorial_ai_agents set
          name = ${input.name}, source_url = ${source.href}, province_id = ${input.provinceId},
          district_id = ${input.districtId}, publisher_user_id = ${publisher.user_id}, category = ${input.category},
          text_model = ${input.textModel}, image_model = ${input.imageModel}, rules = ${input.rules},
          actor_user_id = ${actor}, version = version + 1, next_scan_at = now(), last_result = null,
          activated_at = case when enabled and
            (source_url <> ${source.href} or province_id <> ${input.provinceId}
              or district_id is distinct from ${input.districtId}::uuid) then now() else activated_at end
          where id = ${target.id} and version = ${target.version} returning id`;
        if (!updated) throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
        id = updated.id;
        await sql`delete from editorial_ai_agent_skips where agent_id = ${id}`;
      } else {
        const [created] = await sql<{ id: string }[]>`insert into editorial_ai_agents
          (name, source_url, province_id, district_id, publisher_user_id, category, text_model, image_model, rules, actor_user_id)
          values (${input.name}, ${source.href}, ${input.provinceId}, ${input.districtId}, ${publisher.user_id}, ${input.category},
            ${input.textModel}, ${input.imageModel}, ${input.rules}, ${actor}) returning id`;
        id = created!.id;
      }
      await this.audit(sql, actor, id, target ? 'update' : 'create');
      return toDto((await this.rows(sql, id))[0]!);
    });
  }

  async toggle(actor: string, input: EditorialAgentToggle) {
    await requireSuperAdmin(this.database, actor);
    const requested = new Map(input.agents.map(({ id, version }) => [id, version]));
    return this.database.sql.begin(async (sql) => {
      const rows = await sql<EditorialAgentRow[]>`select * from editorial_ai_agents
        where id = any(${sql.array([...requested.keys()])}::uuid[]) order by id for update`;
      if (
        rows.length !== requested.size ||
        rows.some((row) => requested.get(row.id) !== row.version)
      )
        throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
      const changing = rows.filter((row) => row.enabled !== input.enabled);
      if (input.enabled && changing.length) {
        const first = new URL(changing[0]!.source_url);
        await this.settings.agentConnection(editorialSourceHosts(first), sql);
        for (const row of changing)
          await this.assertPublisherRegion(
            sql,
            row.publisher_user_id,
            row.province_id,
            row.district_id,
          );
      }
      for (const row of changing) {
        await sql`update editorial_ai_agents set enabled = ${input.enabled}, next_scan_at = now(),
          actor_user_id = ${actor}, version = version + 1, last_result = null,
          activated_at = case when ${input.enabled} then now() else activated_at end where id = ${row.id}`;
        await sql`delete from editorial_ai_agent_skips where agent_id = ${row.id}`;
        await this.audit(sql, actor, row.id, input.enabled ? 'enable' : 'disable');
      }
      return { agents: (await this.rows(sql)).map(toDto) };
    });
  }

  async generation(row: EditorialAgentRow): Promise<EditorialGeneration> {
    const hosts = editorialSourceHosts(new URL(row.source_url));
    const connection = await this.settings.agentConnection(hosts);
    const [area] = await this.rows(this.database.sql, row.id);
    if (!area || area.version !== row.version)
      throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
    const target = area.district_name
      ? `${area.district_name} (${area.province_name})`
      : area.province_name;
    const locality = `Kaynak, haberin doğrudan ${target} bölgesini ilgilendirdiğini göstermelidir. Yayıncı veya sitenin bu bölgede olması tek başına yeterli değildir.`;
    const rules = row.rules
      .split(/\r?\n/)
      .map((rule) => rule.trim())
      .filter(Boolean);
    return {
      ...connection,
      textModel: row.text_model,
      imageModel: row.image_model,
      rules: [locality, ...rules],
      publisherUserId: row.publisher_user_id,
    };
  }

  async assertCurrent(
    sql: TransactionSql,
    row: EditorialAgentRow,
    config: EditorialGeneration,
    requireEnabled = true,
  ) {
    const [current] = await sql`select 1 from editorial_ai_agents where id = ${row.id}
      and version = ${row.version} and (enabled or not ${requireEnabled}) for share`;
    if (!current) throw editorialError('EDITORIAL_SETTINGS_CONFLICT', 409);
    await this.settings.assertAgentConnection(sql, config.version);
    await this.assertPublisherRegion(sql, row.publisher_user_id, row.province_id, row.district_id);
  }

  async lookup(id: string) {
    const [row] = await this.database.sql<
      EditorialAgentRow[]
    >`select * from editorial_ai_agents where id = ${id}`;
    if (!row) throw editorialError('EDITORIAL_NOT_FOUND', 404);
    return row;
  }

  private async assertPublisherRegion(
    sql: TransactionSql,
    userId: string,
    provinceId: string,
    districtId: string | null,
  ) {
    await this.settings.assertPublisher(sql, userId);
    const [region] = await sql`select 1 from user_locations where user_id = ${userId}
      and is_active and province_id = ${provinceId} and (${districtId}::uuid is null or district_id = ${districtId}) for share`;
    if (!region) throw editorialError('EDITORIAL_AGENT_PUBLISHER_REGION', 409);
  }

  private async audit(sql: TransactionSql, actor: string, id: string, action: string) {
    await sql`insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
      values (${actor}, ${`news.editorial_agent_${action}`}, 'editorial_news', ${id}, '{}'::jsonb, ${auditScopeColumns(sql, actor)})`;
  }
}
