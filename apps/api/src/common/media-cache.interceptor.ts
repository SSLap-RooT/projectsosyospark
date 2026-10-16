import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

const MEDIA_CONTENT_TYPE = /^(?:image|video|audio)\//i;
const CACHEABLE_MEDIA_PATHS = [
  /^\/api\/v1\/profile\/(?:avatar|cover)\/[^/]+$/,
  /^\/api\/v1\/posts\/[^/]+\/media\/[^/]+$/,
  /^\/api\/v1\/stories\/[^/]+\/media\/[^/]+$/,
  /^\/api\/v1\/events\/[^/]+\/cover$/,
  /^\/api\/v1\/groups\/[^/]+\/(?:avatar|cover)$/,
  /^\/api\/v1\/organizations\/[^/]+\/media\/(?:logo|cover)$/,
  /^\/api\/v1\/organizations\/[^/]+\/gallery\/[^/]+$/,
  /^\/api\/v1\/organizations\/[^/]+\/menu-items\/[^/]+\/image$/,
  /^\/api\/v1\/campaigns\/[^/]+\/image$/,
  /^\/api\/v1\/showcase\/items\/[^/]+\/images\/[^/]+$/,
  /^\/api\/v1\/(?:ads|manual-ads)\/[^/]+\/image$/,
  /^\/api\/v1\/badges\/[^/]+\/icon$/,
];

@Injectable()
export class MediaCacheInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      tap(() => {
        if (
          request.method !== 'GET' ||
          response.headersSent ||
          !CACHEABLE_MEDIA_PATHS.some((pattern) => pattern.test(request.path.replace(/\/+$/, '')))
        ) {
          return;
        }
        const contentType = String(response.getHeader('Content-Type') ?? '');
        if (!MEDIA_CONTENT_TYPE.test(contentType)) return;

        const current = String(response.getHeader('Cache-Control') ?? '');
        if (!current.startsWith('public')) {
          response.setHeader('Cache-Control', 'private, max-age=300, stale-while-revalidate=86400');
          response.setHeader('Vary', appendVary(response.getHeader('Vary'), 'Cookie'));
        }
      }),
    );
  }
}

function appendVary(current: number | string | string[] | undefined, value: string): string {
  const values = String(current ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) values.push(value);
  return values.join(', ');
}
