import { afterEach, expect, it, vi } from 'vitest';
import { GET as archiveIndex } from '../../app/news-archive-sitemap.xml/route';
import { GET as archivePage } from '../../app/news-archive-sitemap/[month]/[file]/route';
import { GET as newsSitemap } from '../../app/news-sitemap.xml/route';
import { GET as robots } from '../../app/robots.txt/route';
import type * as SiteOrigin from '../public/site-origin';

vi.mock('../public/site-origin', async (load) => ({
  ...(await load<typeof SiteOrigin>()),
  siteOrigin: async () => 'https://sosyospark.com',
}));
vi.mock('../public/public-detail-gate', () => ({
  publicApiBase: () => 'http://api.internal/api/v1/public',
}));

afterEach(() => vi.unstubAllGlobals());

const story = {
  slug: 'amasya-kultur-haberi',
  title: 'Kültür, sanat & “Amasya”',
  publishedAt: '2026-12-07T10:00:00.000Z',
  updatedAt: '2026-12-07T11:00:00.000Z',
};

it('announces the archive index and publishes root-level files with canonical news URLs', async () => {
  const api = vi.fn(async (url: string) =>
    Response.json(url.endsWith('/sitemap-index') ? [{ month: '2026-12', pages: 2 }] : [story]),
  );
  vi.stubGlobal('fetch', api);
  expect(await (await robots()).text()).toContain(
    'Sitemap: https://sosyospark.com/news-archive-sitemap.xml',
  );
  const index = await archiveIndex(new Request('https://sosyospark.com/news-archive-sitemap.xml'));
  const xml = await index.text();
  expect(xml).toContain('https://sosyospark.com/news-archive-sitemap-2026-12-1.xml');
  expect(xml).toContain('https://sosyospark.com/news-archive-sitemap-2026-12-2.xml');
  const page = await archivePage(
    new Request('https://sosyospark.com/news-archive-sitemap-2026-12-1.xml'),
    { params: Promise.resolve({ month: '2026-12', file: '1.xml' }) },
  );
  expect(api).toHaveBeenCalledWith(
    'http://api.internal/api/v1/public/news/sitemap/2026-12/1',
    expect.objectContaining({ cache: 'no-store' }),
  );
  expect(await page.text()).toContain(
    `<loc>https://sosyospark.com/haberler/${story.slug}</loc><lastmod>${story.updatedAt}</lastmod>`,
  );
});

it('publishes an escaped Google News title with the original publication date', async () => {
  const api = vi.fn(async () => Response.json([story]));
  vi.stubGlobal('fetch', api);
  const response = await newsSitemap(new Request('https://sosyospark.com/news-sitemap.xml'));
  expect(api).toHaveBeenCalledWith(
    'http://api.internal/api/v1/public/news/sitemap-recent',
    expect.anything(),
  );
  const xml = await response.text();
  expect(xml).toContain('<news:title>Kültür, sanat &amp; “Amasya”</news:title>');
  expect(xml).toContain(`<news:publication_date>${story.publishedAt}</news:publication_date>`);
});

it('keeps temporarily unavailable and invalid sitemap responses distinct', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 502 })),
  );
  const request = new Request('https://sosyospark.com/news-archive-sitemap-2026-12-1.xml');
  const unavailable = await archivePage(request, {
    params: Promise.resolve({ month: '2026-12', file: '1.xml' }),
  });
  expect(unavailable.status).toBe(503);
  expect(unavailable.headers.get('cache-control')).toBe('no-store');
  expect(
    (
      await archivePage(request, {
        params: Promise.resolve({ month: '2026-13', file: '1.xml' }),
      })
    ).status,
  ).toBe(404);
});
