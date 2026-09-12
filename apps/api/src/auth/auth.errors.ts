import { HttpException, HttpStatus } from '@nestjs/common';
import type { AuthErrorCode } from '@sosyospark/contracts';

export class AuthHttpException extends HttpException {
  constructor(
    public readonly errorCode: AuthErrorCode,
    status: HttpStatus,
    message = 'Request failed',
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(
      {
        code: errorCode,
        message,
        ...(fieldErrors ? { fieldErrors } : {}),
      },
      status,
    );
  }
}

export function unauthorized(code: AuthErrorCode = 'UNAUTHORIZED'): AuthHttpException {
  return new AuthHttpException(code, HttpStatus.UNAUTHORIZED, 'Unauthorized');
}

export function forbiddenOrigin(): AuthHttpException {
  return new AuthHttpException('FORBIDDEN_ORIGIN', HttpStatus.FORBIDDEN, 'Forbidden');
}

export function emailNotVerified(): AuthHttpException {
  return new AuthHttpException(
    'EMAIL_NOT_VERIFIED',
    HttpStatus.FORBIDDEN,
    'Email verification required',
  );
}

export function rateLimited(): AuthHttpException {
  return new AuthHttpException('RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS, 'Too many requests');
}
