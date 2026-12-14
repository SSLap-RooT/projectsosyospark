import {
  Body,
  Controller,
  Get,
  HttpCode,
  ForbiddenException,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { StreamableFile } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import {
  authSuccessResponseSchema,
  changePasswordRequestSchema,
  emailVerificationRequestSchema,
  forgotPasswordRequestSchema,
  forgotPasswordResponseSchema,
  loginRequestSchema,
  passwordChangeCodeResponseSchema,
  registerBusinessRequestSchema,
  registerInstitutionRequestSchema,
  registerRequestSchema,
  registrationPendingResponseSchema,
  resendEmailVerificationRequestSchema,
  resetPasswordRequestSchema,
  sessionResponseSchema,
  updateProfileRequestSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CORRELATION_HEADER } from '../common/correlation-id.middleware.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { API_ENV } from '../tokens.js';
import { AuthHttpException, unauthorized } from './auth.errors.js';
import { AuthService } from './auth.service.js';
import { resolveClientIp } from './client-ip.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './cookie.js';
import { OriginGuard } from './origin.guard.js';
import {
  AllowUnverifiedAccount,
  CurrentAuth,
  SessionGuard,
  type AuthenticatedRequest,
} from './session.guard.js';
import { SessionService } from './session.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  @Post('register')
  @UseGuards(OriginGuard)
  async register(
    @Body(new ZodValidationPipe(registerRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = registerRequestSchema.parse(body);
    const result = await this.auth.register(input, requestContext(req, input.captchaToken));
    setNoStore(res);
    return registrationPendingResponseSchema.parse({ ok: true as const, ...result });
  }

  @Post('register/business')
  @UseGuards(OriginGuard)
  async registerBusiness(
    @Body(new ZodValidationPipe(registerBusinessRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = registerBusinessRequestSchema.parse(body);
    const result = await this.auth.registerBusiness(input, requestContext(req, input.captchaToken));
    setNoStore(res);
    return registrationPendingResponseSchema.parse({ ok: true as const, ...result });
  }

  @Post('register/institution')
  @UseGuards(OriginGuard)
  async registerInstitution(
    @Body(new ZodValidationPipe(registerInstitutionRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = registerInstitutionRequestSchema.parse(body);
    const result = await this.auth.registerInstitution(
      input,
      requestContext(req, input.captchaToken),
    );
    setNoStore(res);
    return registrationPendingResponseSchema.parse({ ok: true as const, ...result });
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = loginRequestSchema.parse(body);
    const result = await this.auth.login(input, requestContext(req));
    setSessionCookie(res, result.token, this.env);
    setNoStore(res);
    return authSuccessResponseSchema.parse({ ok: true as const, user: result.user });
  }

  @Post('password/forgot')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = forgotPasswordRequestSchema.parse(body);
    await this.auth.forgotPassword(input, requestContext(req));
    setNoStore(res);
    return forgotPasswordResponseSchema.parse({
      ok: true as const,
      message:
        'Bu e-posta adresiyle eşleşen bir hesap varsa şifre sıfırlama bağlantısı gönderildi.',
    });
  }

  @Post('email/verify')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async verifyEmail(
    @Body(new ZodValidationPipe(emailVerificationRequestSchema)) body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = emailVerificationRequestSchema.parse(body);
    await this.auth.verifyEmail(input.token);
    setNoStore(res);
    return { ok: true as const };
  }

  @Post('email/verification/resend')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async resendEmailVerification(
    @Body(new ZodValidationPipe(resendEmailVerificationRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = resendEmailVerificationRequestSchema.parse(body);
    await this.auth.resendEmailVerification(input, requestContext(req));
    setNoStore(res);
    return forgotPasswordResponseSchema.parse({
      ok: true as const,
      message: 'Kayıt uygunsa doğrulama e-postası gönderildi.',
    });
  }

  @Post('password/reset')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordRequestSchema)) body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = resetPasswordRequestSchema.parse(body);
    await this.auth.resetPassword(input, requestContext(req));
    setNoStore(res);
    return { ok: true as const };
  }

  @Post('logout')
  @HttpCode(200)
  @AllowUnverifiedAccount()
  @UseGuards(OriginGuard, SessionGuard)
  async logout(
    @CurrentAuth() auth: { sessionId: string; user: { id: string } },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout({
      sessionId: auth.sessionId,
      userId: auth.user.id,
      correlationId: req.header(CORRELATION_HEADER) ?? 'unknown',
    });
    clearSessionCookie(res, this.env);
    setNoStore(res);
    return { ok: true as const };
  }

  @Get('session')
  async session(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    const token = readSessionToken(
      req.cookies as Record<string, string>,
      this.env.SESSION_COOKIE_SECURE,
    );
    if (!token) {
      return { authenticated: false as const };
    }
    try {
      const resolved = await this.sessions.resolveSession(token);
      return sessionResponseSchema.parse({
        authenticated: true as const,
        user: resolved.user,
      });
    } catch (error) {
      if (error instanceof AuthHttpException && error.errorCode === 'EMAIL_NOT_VERIFIED') {
        throw error;
      }
      clearSessionCookie(res, this.env);
      throw unauthorized();
    }
  }

  @Post('password/change-code')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async requestPasswordChangeCode(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.requestPasswordChangeCode(auth.user.id);
    setNoStore(res);
    return passwordChangeCodeResponseSchema.parse({ ok: true as const, ...result });
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async changePassword(
    @Body(new ZodValidationPipe(changePasswordRequestSchema)) body: unknown,
    @CurrentAuth() auth: { sessionId: string; user: { id: string } },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = changePasswordRequestSchema.parse(body);
    await this.auth.changePassword(
      auth.user.id,
      auth.sessionId,
      input,
      req.header(CORRELATION_HEADER) ?? 'unknown',
    );
    setNoStore(res);
    return { ok: true as const };
  }
}

@Controller('profile')
export class ProfileController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('me')
  @UseGuards(SessionGuard)
  async me(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const user = await this.auth.getProfile(auth.user.id);
    return { user };
  }

  @Patch('me')
  @UseGuards(OriginGuard, SessionGuard)
  async updateMe(
    @Body(new ZodValidationPipe(updateProfileRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string; accountKind: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = updateProfileRequestSchema.parse(body);
    if (input.username !== undefined && auth.user.accountKind === 'business') {
      throw new ForbiddenException({
        code: 'BUSINESS_HANDLE_SETTINGS_REQUIRED',
        message: 'Use business settings to update the username.',
      });
    }
    const user = await this.auth.updateProfile(auth.user.id, input);
    setNoStore(res);
    return { user };
  }

  @Post('avatar')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadAvatar(
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const user = await this.auth.uploadAvatar(auth.user.id, body, req.header('content-type'));
    return avatarUploadResponseSchema.parse({ user });
  }

  @Get('avatar/:userId')
  @UseGuards(SessionGuard)
  async avatar(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    setNoStore(res);
    const result = await this.auth.getAvatar(auth.user.id, userId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
  @Post('cover')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadCover(
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const user = await this.auth.uploadCover(auth.user.id, body, req.header('content-type'));
    return avatarUploadResponseSchema.parse({ user });
  }

  @Get('cover/:userId')
  @UseGuards(SessionGuard)
  async cover(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    setNoStore(res);
    const result = await this.auth.getCover(auth.user.id, userId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
}

const avatarUploadResponseSchema = z.object({
  user: sessionResponseSchema.shape.user,
});

/**
 * İstemci IP'si yalnızca güvenilir edge başlıklarından çözülür; ham
 * `X-Forwarded-For` okunmaz. Ayrıntı ve gerekçe: `./client-ip.ts`.
 */
function clientIp(req: Request): string | undefined {
  return resolveClientIp(req);
}

function requestContext(
  req: Request,
  captchaToken?: string | undefined,
): {
  correlationId: string;
  ip?: string;
  userAgent?: string;
  captchaToken?: string;
} {
  const ip = clientIp(req);
  const userAgent = req.header('user-agent') || undefined;
  return {
    correlationId: req.header(CORRELATION_HEADER) ?? 'unknown',
    ...(ip ? { ip } : {}),
    ...(userAgent ? { userAgent } : {}),
    ...(captchaToken ? { captchaToken } : {}),
  };
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
