import {
  Body,
  type CanActivate,
  Controller,
  Delete,
  type ExecutionContext,
  Get,
  HttpCode,
  Inject,
  Injectable,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { loadMobileEnv, loadPlayStoreEnv, type ApiEnv } from '@sosyospark/config';
import { loginRequestSchema } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { AuthService } from '../auth/auth.service.js';
import { resolveClientIp } from '../auth/client-ip.js';
import { sessionCookieName } from '../auth/cookie.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { mobileCaptchaPage } from './captcha-page.js';

export const registerDeviceSchema = z
  .object({
    installationId: z.string().uuid(),
    token: z.string().min(20).max(4096).regex(/^\S+$/),
    platform: z.literal('android'),
    enabled: z.boolean(),
  })
  .strict();

@Injectable()
export class MobileEnabledGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    if (!loadMobileEnv().MOBILE_API_ENABLED) throw new NotFoundException();
    return true;
  }
}

@Controller('mobile')
@UseGuards(MobileEnabledGuard)
export class MobileController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  @Get('capabilities')
  capabilities(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return {
      androidPackage: 'com.sosyospark.app',
      push: loadMobileEnv().MOBILE_PUSH_ENABLED,
      digitalPurchases: loadPlayStoreEnv().MOBILE_PLAY_ENABLED,
      accountDeletion: false,
      captchaRequired: Boolean(this.env.TURNSTILE_SECRET_KEY),
      registrationAvailable:
        !this.env.TURNSTILE_SECRET_KEY || Boolean(loadMobileEnv().MOBILE_TURNSTILE_SITE_KEY),
    };
  }

  @Get('captcha')
  async captcha(@Query('state') state: string, @Req() req: Request, @Res() res: Response) {
    const siteKey = loadMobileEnv().MOBILE_TURNSTILE_SITE_KEY;
    if (!siteKey || !z.string().uuid().safeParse(state).success)
      throw new ServiceUnavailableException({ code: 'CAPTCHA_UNAVAILABLE' });
    const ip = resolveClientIp(req);
    await this.limits.assertUserAction(
      createHash('sha256')
        .update(ip ?? 'unknown')
        .digest('hex'),
      'mobile.captcha.ip',
      20,
      60,
    );
    const page = mobileCaptchaPage(siteKey, state);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', page.csp);
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type('html').send(page.html);
  }

  // Dedicated token response: web /auth/login and cookie sessions are unchanged.
  @Post('login')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = resolveClientIp(req);
    const userAgent = req.header('user-agent');
    const result = await this.auth.login(loginRequestSchema.parse(body), {
      ...(ip ? { ip } : {}),
      ...(userAgent ? { userAgent } : {}),
      correlationId: req.header('x-request-id') ?? 'unknown',
    });
    res.setHeader('Cache-Control', 'no-store');
    return {
      ok: true,
      token: result.token,
      cookieName: sessionCookieName(this.env.SESSION_COOKIE_SECURE),
      user: result.user,
    };
  }

  @Post('devices')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async registerDevice(
    @Body(new ZodValidationPipe(registerDeviceSchema)) body: unknown,
    @CurrentAuth() auth: { sessionId: string; user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    if (!loadMobileEnv().MOBILE_PUSH_ENABLED)
      throw new ServiceUnavailableException({ code: 'MOBILE_PUSH_DISABLED' });
    await this.limits.assertUserAction(auth.user.id, 'mobile.register_device', 20, 60);
    const input = registerDeviceSchema.parse(body);
    await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`mobile-device:${input.installationId}`}, 0))`;
      const [same] =
        await sql`select id from mobile_push_devices where installation_id = ${input.installationId}
        and user_id = ${auth.user.id} and session_id = ${auth.sessionId} and token = ${input.token}`;
      if (same) {
        await sql`update mobile_push_devices set enabled = ${input.enabled}, updated_at = now() where id = ${same.id}`;
        if (!input.enabled)
          await sql`delete from mobile_push_jobs where device_id = ${same.id} and status <> 'sent'`;
        return;
      }
      // Replace the ID on account/session changes: queued jobs must never reach the next account.
      await sql`delete from mobile_push_devices where installation_id = ${input.installationId} or token = ${input.token}`;
      await sql`insert into mobile_push_devices (user_id, session_id, installation_id, token, enabled)
        values (${auth.user.id}, ${auth.sessionId}, ${input.installationId}, ${input.token}, ${input.enabled})`;
    });
    return { ok: true };
  }

  @Delete('devices')
  @UseGuards(OriginGuard, SessionGuard)
  async unregisterDevice(
    @Body(new ZodValidationPipe(z.object({ installationId: z.string().uuid() }).strict()))
    body: unknown,
    @CurrentAuth() auth: { sessionId: string; user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    if (!loadMobileEnv().MOBILE_PUSH_ENABLED) return { ok: true };
    const { installationId } = z.object({ installationId: z.string().uuid() }).parse(body);
    await this.database
      .sql`delete from mobile_push_devices where installation_id = ${installationId}
      and user_id = ${auth.user.id} and session_id = ${auth.sessionId}`;
    return { ok: true };
  }
}
