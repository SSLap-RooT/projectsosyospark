import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type { DatabaseClient } from '@sosyospark/database';
import { randomUUID } from 'node:crypto';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import type { EditorialAgentRow } from './editorial-agents.service.js';
import {
  discoveredSourceUrl,
  discoverEditorialArticles,
  editorialSourceHosts,
} from './editorial-discovery.js';
import { editorialDiagnostic } from './editorial-error.js';
import { EditorialNewsService } from './editorial-news.service.js';
import { fetchEditorialSource, publicationTime } from './editorial-source.js';

@Injectable()
export class EditorialAutomationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EditorialAutomationService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;
  private stopped = false;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(EditorialNewsService) private readonly news: EditorialNewsService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  onModuleInit() {
    if (this.env.NODE_ENV !== 'production') return;
    this.timer = setInterval(() => {
      void this.runNext().catch(() => {
        if (!this.stopped) this.logger.warn('Editorial automation tick failed');
      });
    }, 30_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    this.stopped = true;
    clearInterval(this.timer);
  }

  async runNext() {
    if (this.running || this.stopped) return;
    this.running = true;
    const sql = this.database.sql;
    const lease = randomUUID();
    let acquired = false;
    try {
      const [lock] = await sql`update editorial_ai_settings
        set automation_lease_id = ${lease}, automation_lease_until = now() + interval '5 minutes'
        where id = 1 and (automation_lease_until is null or automation_lease_until <= now())
          and exists (select 1 from editorial_ai_agents where enabled and next_scan_at <= now())
        returning id`;
      if (!lock) return;
      acquired = true;
      const [agent] = await sql<EditorialAgentRow[]>`update editorial_ai_agents
        set next_scan_at = now() + interval '10 minutes', last_scan_at = now()
        where id = (select id from editorial_ai_agents where enabled and next_scan_at <= now()
          order by next_scan_at, id limit 1 for update skip locked) returning *`;
      if (!agent) return;
      let result: string;
      try {
        result = await this.scan(agent);
      } catch (error) {
        result =
          editorialDiagnostic(error, 'source')?.code ??
          (error instanceof Error && error.message === 'EDITORIAL_AGENT_SOURCE_UNREADABLE'
            ? 'EDITORIAL_AGENT_SOURCE_UNREADABLE'
            : 'EDITORIAL_AGENT_SCAN_FAILED');
      }
      await sql`update editorial_ai_agents set last_result = ${result},
        last_published_at = case when ${result} = 'published' then now() else last_published_at end,
        next_scan_at = case when ${result} = 'published' then now() + interval '1 minute' else next_scan_at end
        where id = ${agent.id} and version = ${agent.version}`;
    } finally {
      try {
        if (acquired)
          await sql`update editorial_ai_settings set automation_lease_id = null, automation_lease_until = null
          where id = 1 and automation_lease_id = ${lease}`;
      } finally {
        this.running = false;
      }
    }
  }

  private async scan(agent: EditorialAgentRow): Promise<string> {
    if (!agent.activated_at) return 'waiting';
    const activated = new Date(agent.activated_at).getTime();
    const initial = new URL(agent.source_url);
    const hosts = editorialSourceHosts(initial);
    const candidates = await discoverEditorialArticles(initial, hosts);
    const now = Date.now();
    const eligible = candidates
      .filter(
        ({ publishedAt }) =>
          publishedAt === undefined || (publishedAt > activated && publishedAt <= now),
      )
      .sort((a, b) => (a.publishedAt ?? Infinity) - (b.publishedAt ?? Infinity))
      .slice(0, 250);
    const sql = this.database.sql;
    await sql`delete from editorial_ai_agent_skips where agent_id = ${agent.id}
      and skipped_at < now() - interval '14 days'`;
    const urls = eligible.map(({ url }) => url.href);
    if (!urls.length) return 'waiting';
    const seen = await sql<{ source_url: string }[]>`select source_url from editorial_ai_agent_skips
      where agent_id = ${agent.id} and agent_version = ${agent.version} and skipped_at > now() - interval '1 hour'
        and source_url = any(${sql.array(urls)}::text[])
      union select source_url from editorial_news where province_id = ${agent.province_id}
        and source_url = any(${sql.array(urls)}::text[])`;
    const known = new Set(seen.map(({ source_url }) => source_url));
    let rejected = false;
    let duplicate = false;
    let unreadable = false;
    let sourceImageError: string | undefined;
    for (const candidate of eligible.filter(({ url }) => !known.has(url.href)).slice(0, 8)) {
      if (this.stopped) return 'waiting';
      const [current] = await sql`select 1 from editorial_ai_agents
        where id = ${agent.id} and enabled and version = ${agent.version}`;
      if (!current) return 'waiting';
      try {
        const source = await fetchEditorialSource(candidate.url, hosts);
        const canonical = discoveredSourceUrl(source.url, candidate.url, hosts);
        if (!canonical) continue;
        const articleTime = publicationTime(source.publishedAt);
        const publishedAt = Math.min(candidate.publishedAt ?? Infinity, articleTime ?? Infinity);
        if (
          publishedAt > activated &&
          publishedAt <= now &&
          (articleTime === undefined || articleTime <= now)
        ) {
          if (this.stopped) return 'waiting';
          await this.news.publishAutomatically(
            agent,
            { ...source, url: canonical.href },
            new Date(publishedAt),
          );
          return 'published';
        }
        if (publishedAt !== Infinity && publishedAt > now) continue;
      } catch (error) {
        const diagnostic = editorialDiagnostic(error, 'source');
        const code = diagnostic?.code;
        if (!code) throw error;
        this.logger.warn({ agentId: agent.id, sourceUrl: candidate.url.href, diagnostic });
        switch (code) {
          case 'EDITORIAL_SOURCE_UNAVAILABLE':
            unreadable = true;
            continue;
          case 'EDITORIAL_SOURCE_IMAGE_UNAVAILABLE':
            sourceImageError = code;
            continue;
          case 'EDITORIAL_SOURCE_IMAGE_MISSING':
            sourceImageError ??= code;
            break;
          case 'EDITORIAL_RULES_REJECTED':
            rejected = true;
            break;
          case 'EDITORIAL_SOURCE_NO_ARTICLE':
          case 'EDITORIAL_SOURCE_UNREADABLE':
          case 'EDITORIAL_SOURCE_TOO_LARGE':
          case 'EDITORIAL_SOURCE_ADDRESS_NOT_ALLOWED':
            unreadable = true;
            break;
          case 'EDITORIAL_SOURCE_ALREADY_IMPORTED':
          case 'EDITORIAL_STORY_ALREADY_PUBLISHED':
            duplicate = true;
            break;
          default:
            return code;
        }
      }
      await sql`insert into editorial_ai_agent_skips (agent_id, agent_version, source_url)
        select id, version, ${candidate.url.href} from editorial_ai_agents
        where id = ${agent.id} and version = ${agent.version}
        on conflict (agent_id, agent_version, source_url) do update set skipped_at = excluded.skipped_at`;
    }
    if (sourceImageError) return sourceImageError;
    if (rejected) return 'review_rejected';
    if (duplicate && !unreadable) return 'EDITORIAL_STORY_ALREADY_PUBLISHED';
    return unreadable ? 'EDITORIAL_AGENT_SOURCE_UNREADABLE' : 'waiting';
  }
}
