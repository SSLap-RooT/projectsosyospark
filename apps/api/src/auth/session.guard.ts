import {
  Inject,
  Injectable,
  SetMetadata,
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type { SessionUser } from '@sosyospark/contracts';
import type { Request } from 'express';
import { Reflector } from '@nestjs/core';
import { API_ENV } from '../tokens.js';
import { readSessionToken } from './cookie.js';
import { SessionService } from './session.service.js';

export interface AuthenticatedRequest extends Request {
  auth?: {
    sessionId: string;
    user: SessionUser;
  };
}

const ALLOW_UNVERIFIED_ACCOUNT = 'auth:allow-unverified-account';

export const AllowUnverifiedAccount = () => SetMetadata(ALLOW_UNVERIFIED_ACCOUNT, true);

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.auth) {
      return true;
    }
    const token = readSessionToken(
      request.cookies as Record<string, string>,
      this.env.SESSION_COOKIE_SECURE,
    );
    const allowUnverifiedAccount = this.reflector.getAllAndOverride<boolean>(
      ALLOW_UNVERIFIED_ACCOUNT,
      [context.getHandler(), context.getClass()],
    );
    const resolved = await this.sessions.resolveSession(token, {
      allowUnverifiedAccount: Boolean(allowUnverifiedAccount),
    });
    request.auth = {
      sessionId: resolved.sessionId,
      user: resolved.user,
    };
    return true;
  }
}

export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): { sessionId: string; user: SessionUser } => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new Error('Missing auth context');
    }
    return request.auth;
  },
);
