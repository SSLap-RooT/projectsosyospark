import { beforeEach, describe, expect, it, vi } from 'vitest';

const headerStore = new Map<string, string>();

vi.mock('next/headers', () => ({
  headers: async () => ({ get: (name: string) => headerStore.get(name) ?? null }),
}));

const { GET } = await import('./route');

async function sitemapXml(ifNoneMatch?: string, failed = false): Promise<Response> {
  const item = (slug: string) => [{ slug, updatedAt: '2026-01-01T00:00:00.000Z' }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (failed) return new Response('{}', { status: 500 });
      if (url.endsWith('/cities')) return Response.json({ cities: [] });
      if (url.endsWith('/districts')) return Response.json({ districts: [] });
      return Response.json({
        events: item('bilim-bulusmasi'),
        groups: item('kitap-kulubu'),
        organizations: item('yerel-isletme'),
        profiles: item('AmasyaHaber'),
        campaigns: [],
      });
    }),
  );
  const response = await GET(
    new Request('http://localhost:3000/sitemap.xml', {
      headers: ifNoneMatch ? { 'if-none-match': ifNoneMatch } : {},
    }),
  );
  return response;
}

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] ?? '');
}

beforeEach(() => {
  headerStore.clear();
  headerStore.set('x-forwarded-host', 'sosyospark.com');
  headerStore.set('x-forwarded-proto', 'https');
  vi.unstubAllGlobals();
});

describe('sitemap homepages', () => {
  it('lists the public child safety standards', async () => {
    expect(locs(await (await sitemapXml()).text())).toContain(
      'https://sosyospark.com/cocuk-guvenligi',
    );
  });

  it('lists all three homepages, not just the Turkish one', async () => {
    const xml = await (await sitemapXml()).text();
    const urls = locs(xml);
    // /en and /de are real homepages now; leaving them out made the two
    // prefixed homes orphans that no crawler could reach from the sitemap.
    expect(urls).toContain('https://sosyospark.com/');
    expect(urls).toContain('https://sosyospark.com/en');
    expect(urls).toContain('https://sosyospark.com/de');
  });

  it('gives each homepage the full alternate set', async () => {
    const xml = await (await sitemapXml()).text();
    expect(xml).toContain('hreflang="x-default" href="https://sosyospark.com/"');
    expect(xml).toContain('hreflang="en" href="https://sosyospark.com/en"');
    expect(xml).toContain('hreflang="de" href="https://sosyospark.com/de"');
  });

  it('does not claim a lastmod it does not have', async () => {
    const xml = await (await sitemapXml()).text();
    const home = xml.match(/<url><loc>https:\/\/sosyospark\.com\/en<\/loc>.*?<\/url>/)?.[0] ?? '';
    expect(home).not.toContain('<lastmod>');
  });
});

describe('sitemap conditional requests', () => {
  it('lists canonical anonymous entity URLs in each language', async () => {
    const urls = locs(await (await sitemapXml()).text());
    expect(urls).toEqual(
      expect.arrayContaining([
        'https://sosyospark.com/etkinlikler/bilim-bulusmasi',
        'https://sosyospark.com/gruplar/kitap-kulubu',
        'https://sosyospark.com/isletmeler/yerel-isletme',
        'https://sosyospark.com/kullanici/AmasyaHaber',
        'https://sosyospark.com/en/user/AmasyaHaber',
        'https://sosyospark.com/de/benutzer/AmasyaHaber',
      ]),
    );
    expect(urls).not.toContain('https://sosyospark.com/kullanici/amasyahaber');
  });

  it('signals temporary failure instead of serving a successful partial sitemap', async () => {
    const response = await sitemapXml(undefined, true);
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('300');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('answers 304 when the caller already has the current body', async () => {
    const first = await sitemapXml();
    const etag = first.headers.get('etag') ?? '';
    expect(etag).toMatch(/^W\/".+"$/);

    const second = await sitemapXml(etag);
    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');
  });

  it('answers 200 when the caller has an older body', async () => {
    const response = await sitemapXml('W/"stale"');
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<urlset');
  });
});
