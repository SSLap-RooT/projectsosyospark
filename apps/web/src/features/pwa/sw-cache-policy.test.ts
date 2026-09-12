import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('service worker cache policy', () => {
  it('does not cache /api/ responses', () => {
    const swPath = path.resolve(__dirname, '../../../public/sw.js');
    const source = readFileSync(swPath, 'utf8');

    expect(source).toContain('isUnsafeToCache');
    expect(source).toContain('isApiRequest');
    expect(source).toMatch(/never write to Cache Storage|Network only for API/i);

    // Ensure API paths are treated as unsafe / network-only before any cache.put
    const apiGuardIndex = source.indexOf('function isApiRequest');
    const cachePutIndex = source.indexOf('cache.put');
    expect(apiGuardIndex).toBeGreaterThan(-1);
    expect(cachePutIndex).toBeGreaterThan(apiGuardIndex);

    // Precache list must not include API endpoints
    const precacheMatch = source.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/);
    expect(precacheMatch).not.toBeNull();
    expect(precacheMatch?.[1] ?? '').not.toContain('/api/');

    // Fetch handler returns early for API (network-only, no cache write)
    expect(source).toContain('if (isUnsafeToCache(request, url) || isApiRequest(url))');
  });
});
