import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type { Request } from 'express';
import { API_ENV } from '../tokens.js';
import { forbiddenOrigin } from './auth.errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    if (!isSameOriginRequest(request, this.env.APP_ORIGIN, this.env.CORS_ORIGIN)) {
      throw forbiddenOrigin();
    }
    return true;
  }
}

export function isSameOriginRequest(
  request: Pick<Request, 'headers'>,
  appOrigin: string,
  corsOrigin: string,
): boolean {
  const allowed = new Set(
    [appOrigin, corsOrigin]
      .map((value) => normalizeOrigin(value))
      .filter((value): value is string => Boolean(value)),
  );

  const originHeader = request.headers.origin;
  if (typeof originHeader === 'string' && originHeader.length > 0) {
    const normalized = normalizeOrigin(originHeader);
    return normalized !== null && allowed.has(normalized);
  }

  const referer = request.headers.referer;
  if (typeof referer === 'string' && referer.length > 0) {
    try {
      const normalized = normalizeOrigin(new URL(referer).origin);
      return normalized !== null && allowed.has(normalized);
    } catch {
      return false;
    }
  }

  // Missing Origin/Referer on a state-changing request is rejected.
  return false;
}

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}
