import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthHttpException } from '../auth/auth.errors.js';
import { CORRELATION_HEADER } from './correlation-id.middleware.js';

@Catch()
export class SafeHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = request.header(CORRELATION_HEADER) ?? 'unknown';

    // Guards can reject before controller/interceptor cache headers are applied.
    // Error payloads must never inherit the successful media response's cache policy.
    response.setHeader('Cache-Control', 'no-store');

    const creditErrors: Record<string, string> = {
      INSUFFICIENT_PARTICIPATION_CREDITS: 'Bu ihaleye katılmak için yeterli Katılım Hakkınız yok.',
      AUCTION_REQUIRED_CREDITS_LOCKED: 'İlk katılımdan sonra gerekli Katılım Hakkı değiştirilemez.',
      PARTICIPATION_RESERVATION_REQUIRED: 'Aktif Katılım Hakkı rezervasyonu gerekli.',
    };
    if (exception instanceof Error && creditErrors[exception.message]) {
      response
        .status(HttpStatus.CONFLICT)
        .json({ code: exception.message, message: creditErrors[exception.message], requestId });
      return;
    }

    if (exception instanceof AuthHttpException) {
      const retry = exception.fieldErrors?.retryAfter?.[0];
      if (exception.getStatus() === 429 && retry) response.setHeader('Retry-After', retry);
      response.status(exception.getStatus()).json({
        code: exception.errorCode,
        message: exception.message,
        requestId,
        ...(exception.fieldErrors ? { fieldErrors: exception.fieldErrors } : {}),
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      let code = status === HttpStatus.SERVICE_UNAVAILABLE ? 'NOT_READY' : 'HTTP_ERROR';
      let message = 'Request failed';
      let details: Record<string, unknown> | undefined;
      let fieldErrors: Record<string, string[]> | undefined;

      if (typeof payload === 'string') {
        message = payload;
      } else if (typeof payload === 'object' && payload !== null) {
        const obj = payload as {
          message?: unknown;
          code?: unknown;
          details?: Record<string, unknown>;
          fieldErrors?: Record<string, string[]>;
        };
        if (typeof obj.message === 'string') {
          message = obj.message;
        } else if (Array.isArray(obj.message)) {
          message = 'Validation failed';
          code = 'VALIDATION_FAILED';
        }
        if (typeof obj.code === 'string') {
          code = obj.code;
        }
        if (obj.details) {
          details = obj.details;
        }
        if (obj.fieldErrors) {
          fieldErrors = obj.fieldErrors;
        }
      }

      if (message === 'Validation failed') {
        code = 'VALIDATION_FAILED';
      }

      response.status(status).json({
        code,
        message,
        requestId,
        ...(details ? { details } : {}),
        ...(fieldErrors ? { fieldErrors } : {}),
      });
      return;
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      requestId,
    });
  }
}
