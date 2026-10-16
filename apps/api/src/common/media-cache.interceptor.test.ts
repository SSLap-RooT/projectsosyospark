import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { MediaCacheInterceptor } from './media-cache.interceptor.js';

function response(headers: Record<string, string> = {}) {
  const stored = new Map(Object.entries(headers));
  return {
    headersSent: false,
    getHeader: (name: string) => stored.get(name),
    setHeader: (name: string, value: string) => stored.set(name, value),
    stored,
  };
}

async function run(path: string, contentType: string, cacheControl = 'no-store') {
  const res = response({ 'Content-Type': contentType, 'Cache-Control': cacheControl });
  const context = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', path }),
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
  const next = { handle: () => of(null) } as CallHandler;
  await lastValueFrom(new MediaCacheInterceptor().intercept(context, next));
  return res.stored;
}

describe('MediaCacheInterceptor', () => {
  it('privately caches user-facing media and varies it by session cookie', async () => {
    const headers = await run('/api/v1/posts/post-id/media/media-id', 'image/webp');
    expect(headers.get('Cache-Control')).toBe('private, max-age=300, stale-while-revalidate=86400');
    expect(headers.get('Vary')).toBe('Cookie');
  });

  it('retains public caching for anonymous public media', async () => {
    const headers = await run(
      '/api/v1/campaigns/campaign-id/image',
      'image/webp',
      'public, max-age=300',
    );
    expect(headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(headers.has('Vary')).toBe(false);
  });

  it('caches badge icons, including requests with a trailing slash', async () => {
    const headers = await run('/api/v1/badges/community/icon/', 'image/webp');
    expect(headers.get('Cache-Control')).toContain('private, max-age=300');
  });

  it('does not cache administrative, nested private, or document routes', async () => {
    const admin = await run('/api/v1/admin/organizations/org-id/logo', 'image/webp');
    const nestedPrivate = await run(
      '/api/v1/organizations/org-id/posts/post-id/media/media-id',
      'image/webp',
    );
    const document = await run(
      '/api/v1/organizations/org-id/documents/document-id',
      'application/pdf',
    );
    expect(admin.get('Cache-Control')).toBe('no-store');
    expect(nestedPrivate.get('Cache-Control')).toBe('no-store');
    expect(document.get('Cache-Control')).toBe('no-store');
  });
});
