import { publicApiBase } from '../public/public-detail-gate';
import { ifNoneMatchSatisfied, weakEtag } from './etag';

export const sitemapNamespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';

export async function fetchSitemapData<T>(path: string, schema: { parse(input: unknown): T }) {
  const response = await fetch(`${publicApiBase()}${path}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Sitemap data returned HTTP ${response.status}`);
  return schema.parse(await response.json());
}

export function sitemapResponse(request: Request, body: string, maxAge: number) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>${body}`;
  const etag = weakEtag(xml);
  const headers = {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': `public, max-age=${maxAge}`,
    ETag: etag,
  };
  return ifNoneMatchSatisfied(request.headers.get('if-none-match'), etag)
    ? new Response(null, { status: 304, headers })
    : new Response(xml, { headers });
}

export function sitemapUnavailable() {
  return new Response('Sitemap temporarily unavailable', {
    status: 503,
    headers: { 'Cache-Control': 'no-store', 'Retry-After': '300' },
  });
}
