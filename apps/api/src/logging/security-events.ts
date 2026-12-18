import {
  Controller,
  Body,
  Post,
  Query,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Get,
  Header,
  Inject,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import type { RequestHandler } from 'express';
import type { ApiEnv } from '@sosyospark/config';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import type { DatabaseClient } from '@sosyospark/database';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { DATABASE_CLIENT, API_ENV } from '../tokens.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { CurrentAuth, SessionGuard, type AuthenticatedRequest } from '../auth/session.guard.js';
import { resolveClientIp } from '../auth/client-ip.js';
import { managedRoute } from '../auth/admin-email.service.js';

export function classify(path: string, status: number, agent: string) {
  const url = path.toLowerCase().replace(/\/+$/, '');
  const bot = /bot\b|crawler|spider|headlesschrome|scrapy|python-requests|curl\/|wget\//i.test(
    agent.slice(0, 512),
  );
  const panel = managedRoute(url);
  const login = /^\/api\/v1\/(auth|mobile)\/login$/.test(url);
  const otp = url.startsWith('/api/v1/auth/panel-verification/');
  const area = otp
    ? 'verification'
    : panel
      ? 'panel'
      : url.startsWith('/api/v1/mobile/')
        ? 'mobile'
        : url.startsWith('/api/v1/auth/')
          ? 'account'
          : 'site';
  let kind: string;
  if (status === 422 && url.endsWith('/gps-attendance')) kind = 'mockLocation';
  else if (status === 429) kind = 'rate';
  else if (status >= 500) kind = 'server';
  else if (login && status >= 400) kind = 'login';
  else if (otp && url.endsWith('/confirm')) kind = status >= 400 ? 'invalid' : 'verified';
  else if (otp && url.endsWith('/send')) kind = status >= 400 ? 'mailError' : 'sent';
  else if (panel && [401, 403].includes(status)) kind = 'denied';
  else if (
    /(?:^|\/)(?:\.env|\.git|wp-admin|wp-login\.php|phpmyadmin|xmlrpc\.php|etc\/passwd)(?:\/|$)|%2e%2e/i.test(
      url,
    )
  )
    kind = 'scan';
  else if (status === 403) kind = 'forbidden';
  else if (bot) kind = 'bot';
  else if (status === 413) kind = 'size';
  else return null;
  return { area, kind, bot };
}
// Retain only browser/OS product identifiers. Do not copy arbitrary header payloads.
export function browserIdentity(agent: string) {
  return (
    agent
      .slice(0, 512)
      .match(
        /\b(?:(?:Chrome|CriOS|EdgA?|Firefox|FxiOS|Safari|Version|Opera|OPR|Mozilla|AppleWebKit|okhttp|SosyoSpark|Googlebot|bingbot|curl|wget|python-requests|HeadlessChrome)\/[\d.]{1,24}|(?:Android|Windows NT|iPhone OS|Mac OS X)[ _][\d._]{1,18}|Linux|Mobile|iPad|iPhone|bot|crawler|spider)\b/gi,
      ) ?? []
  )
    .join(' ')
    .slice(0, 300);
}
const pageSize = 500;
const searchSchema = z
  .object({
    hours: z.union([z.literal(1), z.literal(24), z.literal(168), z.literal(720)]),
    q: z.string().trim().max(120).default(''),
    kind: z
      .string()
      .regex(/^[A-Za-z]{1,24}$/)
      .optional(),
    area: z.enum(['account', 'verification', 'panel', 'mobile', 'site']).optional(),
    priority: z.enum(['high', 'review', 'info']).optional(),
    group: z.enum(['failed', 'bots', 'high']).optional(),
    ip: z.union([z.ipv4(), z.ipv6()]).optional(),
    before: z
      .string()
      .regex(/^[1-9]\d{0,17}$/)
      .optional(),
  })
  .strict();
type Search = z.infer<typeof searchSchema>;

const clearSchema = z
  .object({
    ids: z
      .array(z.string().regex(/^[1-9]\d{0,17}$/))
      .min(1)
      .max(pageSize),
    confirmed: z.literal(true),
  })
  .strict();

@Injectable()
export class SecurityEvents {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
  ) {}
  private pending = 0;
  private minute = -1;
  private written = 0;
  private traffic = new Map<string, number>();
  private cleanup = setInterval(() => void this.expire(), 3600000).unref();
  onModuleInit() {
    void this.expire();
  }
  onModuleDestroy() {
    clearInterval(this.cleanup);
  }
  private async expire() {
    try {
      await this.database
        .sql`delete from security_activity where recorded_at<now()-interval '30 days'`;
    } catch {
      this.failedAt = Date.now();
    }
  }
  private failedAt: number | null = null;
  middleware(): RequestHandler {
    return (req: AuthenticatedRequest, res, next) => {
      const started = Date.now();
      res.once('finish', () => {
        const at = Date.now(),
          minute = Math.floor(at / 60000);
        if (this.minute !== minute) {
          this.minute = minute;
          this.traffic.clear();
          this.written = 0;
        }
        const ip = resolveClientIp(req);
        const key = ip ?? 'unknown';
        const requests = (this.traffic.get(key) ?? 0) + 1;
        if (this.traffic.size < 20000 || this.traffic.has(key)) this.traffic.set(key, requests);
        const agent = req.header('user-agent') ?? '';
        const summary = classify(req.path, res.statusCode, agent);
        // Sample sustained bursts even when all requests succeeded.
        const burst = requests % 60 === 0;
        if (!summary && !burst) return;
        // Bound storage and writes under sustained floods. Keep periodic traffic samples.
        if (requests > 120 && !burst && (summary?.kind === 'bot' || summary?.kind === 'rate'))
          return;
        if (this.pending >= 32 || this.written >= 600) {
          this.failedAt = at;
          return;
        }
        this.written++;
        const user = req.auth?.user;
        const source = createHmac('sha256', this.env.SESSION_SECRET)
          .update(key)
          .digest('hex')
          .slice(0, 10);
        const route: unknown = req.route?.path;
        const event = {
          ...(summary ?? { area: 'site', kind: 'traffic', bot: false }),
          ip: ip ?? null,
          source,
          at,
          status: res.statusCode,
          retryAfter: res.statusCode === 429 ? Number(res.getHeader('Retry-After')) || null : null,
          requests,
          duration: Math.max(0, at - started),
          method: req.method.slice(0, 12),
          route: typeof route === 'string' ? route.slice(0, 140) : null,
          browser: browserIdentity(agent),
          actor: user
            ? { id: user.id, username: user.profile.username, name: user.profile.displayName }
            : null,
        };
        this.pending++;
        void this.database
          .sql`insert into security_activity(detail) values (${JSON.stringify(event)}::jsonb)`
          .catch(() => {
            this.failedAt = at;
          })
          .finally(() => {
            this.pending--;
          });
      });
      next();
    };
  }
  async clear(actor: string, ids: string[]) {
    await this.limits.assertUserAction(actor, 'security.clear', 30, 60);
    return this.database.sql.begin(async (tx) => {
      const removed =
        await tx`delete from security_activity where id=any(${ids}::bigint[]) returning id`;
      if (removed.length !== ids.length) throw new ConflictException();
      await tx`insert into admin_audit_events(actor_user_id,action,target_type,metadata)
          values(${actor},'security.activity_cleared','security-events',${JSON.stringify({ count: removed.length })}::jsonb)`;
      return { removed: removed.length };
    });
  }
  async search(actor: string, input: Search) {
    await this.limits.assertUserAction(actor, 'security.search', 90, 60);
    return this.recent(input.before, input);
  }
  async recent(before?: string, filter?: Search) {
    if (before !== undefined && !/^[1-9]\d{0,17}$/.test(before)) throw new BadRequestException();
    const sql = this.database.sql;
    const size = filter ? 25 : pageSize;
    const cutoff = new Date(Date.now() - (filter?.hours ?? 720) * 3600000).toISOString();
    const high = sql`(detail->>'kind' in ('scan','denied','invalid','mockLocation') or coalesce((detail->>'requests')::integer,0)>=180 or (detail->>'status')::integer>=500)`;
    const attention = sql`((detail->>'status')::integer>=400 or detail->>'bot'='true' or coalesce((detail->>'requests')::integer,0)>=60)`;
    const failed = sql`detail->>'kind' in ('login','invalid')`;
    const bots = sql`detail->>'bot'='true'`;
    const where = sql`recorded_at>=${cutoff}::timestamptz`;
    const [summary] = filter
      ? await sql`select count(*)::int as total,
         (count(*) filter(where ${high}))::int as high,
         (count(*) filter(where ${failed}))::int as failed,
         (count(*) filter(where ${bots}))::int as bots
         from security_activity where ${where}`
      : [];
    const conditions = [
      where,
      sql`id<${before ?? '9223372036854775807'}::bigint`,
      ...(filter?.area ? [sql`detail->>'area'=${filter.area}`] : []),
      ...(filter?.kind ? [sql`detail->>'kind'=${filter.kind}`] : []),
      ...(filter?.ip ? [sql`detail->>'ip'=${filter.ip}`] : []),
      ...(filter?.group ? [{ failed, bots, high }[filter.group]] : []),
      ...(filter?.priority
        ? [
            {
              high,
              review: sql`not ${high} and ${attention}`,
              info: sql`not ${high} and not ${attention}`,
            }[filter.priority],
          ]
        : []),
      ...(filter?.q
        ? [
            sql`strpos(lower(translate(concat_ws(' ',detail->>'ip',detail#>>'{actor,name}',detail#>>'{actor,username}',detail#>>'{actor,id}',detail->>'browser',detail->>'status',detail->>'route',detail->>'method'),'İIı','iii')),lower(translate(${filter.q}::text,'İIı','iii')))>0`,
          ]
        : []),
    ];
    const matches = conditions.reduce((left, right) => sql`${left} and ${right}`);
    const rows = await sql<
      { id: string; detail: Record<string, unknown> }[]
    >`select id::text,detail from security_activity where ${matches} order by security_activity.id desc limit ${size + 1}`;
    const events = rows.slice(0, size).map((row) => ({ ...row.detail, id: row.id }));
    const next = rows.length > size ? events.at(-1)?.id : null;
    let host = null;
    try {
      const { at, sshDenied, sshOk, alerts, edge, storage } = JSON.parse(
        await readFile('/run/sosyospark-monitor/summary.json', 'utf8'),
      );
      if (
        Number.isSafeInteger(at) &&
        Number.isInteger(sshDenied) &&
        Number.isInteger(sshOk) &&
        Array.isArray(alerts) &&
        alerts.every((x) => typeof x === 'string')
      )
        host = {
          at,
          sshDenied,
          sshOk,
          alerts,
          edge,
          storage:
            storage && Number.isSafeInteger(storage.freeBytes) && storage.freeBytes >= 0
              ? {
                  freeBytes: storage.freeBytes,
                  changeBytes: Number.isSafeInteger(storage.changeBytes)
                    ? storage.changeBytes
                    : null,
                  archiveAt:
                    Number.isSafeInteger(storage.archiveAt) &&
                    storage.archiveAt > 0 &&
                    storage.archiveAt <= at
                      ? storage.archiveAt
                      : null,
                }
              : null,
        };
    } catch {
      /* Optional on development and disaster recovery hosts. */
    }
    return { events, host, next, failedAt: this.failedAt, summary };
  }
}
@Controller('admin/security-events')
@UseGuards(SessionGuard, OriginGuard)
export class SecurityEventsController {
  constructor(@Inject(SecurityEvents) private readonly events: SecurityEvents) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Query('before') before: string | undefined,
    @CurrentAuth() auth: NonNullable<AuthenticatedRequest['auth']>,
  ) {
    if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
    return this.events.recent(before);
  }
  @Post('search')
  @Header('Cache-Control', 'no-store')
  async search(
    @CurrentAuth() auth: NonNullable<AuthenticatedRequest['auth']>,
    @Body(new ZodValidationPipe(searchSchema)) input: Search,
  ) {
    if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
    return this.events.search(auth.user.id, input);
  }
  @Post('clear')
  @Header('Cache-Control', 'no-store')
  async clear(
    @CurrentAuth() auth: NonNullable<AuthenticatedRequest['auth']>,
    @Body(new ZodValidationPipe(clearSchema)) input: z.infer<typeof clearSchema>,
  ) {
    if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
    return this.events.clear(auth.user.id, input.ids);
  }
}
