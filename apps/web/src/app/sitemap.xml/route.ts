import { publicSitemapResponseSchema } from '@sosyospark/contracts';
import { publicApiBase } from '../../features/public/public-detail-gate';
import { siteOrigin, xmlEscape } from '../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

type Entry = { slug: string; updatedAt: string };

type Section = {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
  entries: Entry[];
};

/**
 * Static, permanently public pages. Only URLs that answer 200 without a session
 * belong here; anything behind the auth gate is excluded on purpose.
 */
const STATIC_PAGES: Array<{
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}> = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/hakkimizda', changefreq: 'monthly', priority: '0.5' },
  { path: '/yardim', changefreq: 'monthly', priority: '0.4' },
  { path: '/gizlilik', changefreq: 'monthly', priority: '0.3' },
  { path: '/cerez-politikasi', changefreq: 'monthly', priority: '0.3' },
  { path: '/mesafeli-satis-sozlesmesi', changefreq: 'monthly', priority: '0.3' },
  { path: '/teslimat-ve-iade', changefreq: 'monthly', priority: '0.3' },
];

function urlNode(
  loc: string,
  lastmod: string | null,
  changefreq: string,
  priority: string,
): string {
  const lastmodNode = lastmod ? `<lastmod>${xmlEscape(lastmod)}</lastmod>` : '';
  return `<url><loc>${xmlEscape(loc)}</loc>${lastmodNode}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;
}

export async function GET() {
  const site = await siteOrigin();
  const nodes: string[] = [];

  // Static pages have no per-page timestamp in this app; omitting lastmod is the
  // honest option — a fabricated or build-time value would be a lie to crawlers.
  for (const page of STATIC_PAGES) {
    nodes.push(urlNode(`${site}${page.path}`, null, page.changefreq, page.priority));
  }

  try {
    const response = await fetch(`${publicApiBase()}/sitemap`, {
      next: { revalidate: 3600 },
    });
    if (response.ok) {
      const data = publicSitemapResponseSchema.parse(await response.json());
      const sections: Section[] = [
        {
          path: '/etkinlikler',
          changefreq: 'daily',
          priority: '0.9',
          entries: data.events,
        },
        {
          path: '/gruplar',
          changefreq: 'weekly',
          priority: '0.7',
          entries: data.groups,
        },
        {
          path: '/isletmeler',
          changefreq: 'weekly',
          priority: '0.8',
          entries: data.organizations,
        },
        {
          path: '/kampanyalar',
          changefreq: 'weekly',
          priority: '0.7',
          entries: data.campaigns,
        },
        {
          path: '/kullanici',
          changefreq: 'weekly',
          priority: '0.6',
          entries: data.profiles,
        },
        {
          path: '/gonderi',
          changefreq: 'weekly',
          priority: '0.6',
          entries: data.posts,
        },
      ];
      for (const section of sections) {
        for (const entry of section.entries) {
          nodes.push(
            urlNode(
              `${site}${section.path}/${encodeURIComponent(entry.slug)}`,
              entry.updatedAt,
              section.changefreq,
              section.priority,
            ),
          );
        }
      }
      // The /en and /de detail routes still require a session, so they answer 307
      // for crawlers. Listing them here would advertise URLs that never render.
    }
  } catch {
    // A failing API must not take the sitemap down; static pages still ship.
  }

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${nodes.join('')}</urlset>`,
    {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
}
