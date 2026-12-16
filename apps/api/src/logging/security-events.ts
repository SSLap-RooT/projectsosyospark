import {
  Controller,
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
import { API_ENV } from '../tokens.js';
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
  if (status === 429) kind = 'rate';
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
const stream = 'security:recent:v1';
const maxAge = 7 * 86400;
@Injectable()
export class SecurityEvents {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}
  private pending = 0;
  middleware(): RequestHandler {
    return (req: AuthenticatedRequest, res, next) => {
      res.once('finish', () => {
        const summary = classify(req.path, res.statusCode, req.header('user-agent') ?? '');
        if (!summary || this.pending >= 64) return;
        const at = Date.now();
        const source = createHmac('sha256', this.env.SESSION_SECRET)
          .update(
            JSON.stringify([
              'security',
              Math.floor(at / 86400000),
              resolveClientIp(req) ?? 'unknown',
            ]),
          )
          .digest('hex')
          .slice(0, 10);
        const event = { ...summary, at, source, status: res.statusCode };
        this.pending++;
        void this.record(event)
          .catch(() => {
            /* The request has already finished. */
          })
          .finally(() => {
            this.pending--;
          });
      });
      next();
    };
  }
  private async record(event: {
    area: string;
    kind: string;
    bot: boolean;
    at: number;
    source: string;
    status: number;
  }) {
    const store = await this.limits.securityStore();
    await store
      .multi()
      .lpush(stream, JSON.stringify(event))
      .ltrim(stream, 0, 1999)
      .expire(stream, maxAge)
      .exec();
  }
  async recent() {
    const store = await this.limits.securityStore();
    const rows = await store.lrange(stream, 0, 1999);
    const events = rows.flatMap((raw) => {
      try {
        const { at, kind, area, bot, status, source } = JSON.parse(raw);
        if (
          !Number.isSafeInteger(at) ||
          at < Date.now() - maxAge * 1000 ||
          !Number.isInteger(status) ||
          !/^[a-f0-9]{10}$/.test(source) ||
          typeof kind !== 'string' ||
          typeof area !== 'string'
        )
          return [];
        return [{ at, kind, area, bot: bot === true, status, source }];
      } catch {
        return [];
      }
    });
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
    return { events, host };
  }
}
@Controller('admin/security-events')
@UseGuards(SessionGuard)
export class SecurityEventsController {
  constructor(@Inject(SecurityEvents) private readonly events: SecurityEvents) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentAuth() auth: NonNullable<AuthenticatedRequest['auth']>) {
    if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
    return this.events.recent();
  }
}
