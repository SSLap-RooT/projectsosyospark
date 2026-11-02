import { publicSitemapResponseSchema } from '@sosyospark/contracts';
import { publicApiBase } from '../../features/public/public-detail-gate';
import { siteOrigin, xmlEscape } from '../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

type Entry = { slug: string; updatedAt: string };

type Section = {
  /** Turkish prefix, used as the canonical form and as the base for locales. */
  path: string;
  /** Localized prefixes, or null when only the Turkish route renders publicly. */
  localized: { tr: string; en: string; de: string } | null;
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

/**
 * The four list hubs. They render publicly in all three locales, so each is
 * listed in each language with the full alternate set — without them the
 * homepage → list → detail chain has no middle rung for a crawler to follow.
 */
const LIST_PAGES: Array<{ tr: string; en: string; de: string; priority: string }> = [
  { tr: '/etkinlikler', en: '/en/events', de: '/de/veranstaltungen', priority: '0.9' },
  { tr: '/gruplar', en: '/en/groups', de: '/de/gruppen', priority: '0.8' },
  {
    tr: '/isletmeler',
    en: '/en/organizations',
    de: '/de/organisationen',
    priority: '0.8',
  },
  { tr: '/kampanyalar', en: '/en/campaigns', de: '/de/kampagnen', priority: '0.7' },
];

function urlNode(
  loc: string,
  lastmod: string | null,
  changefreq: string,
  priority: string,
  alternates: Record<string, string> = {},
): string {
  const lastmodNode = lastmod ? `<lastmod>${xmlEscape(lastmod)}</lastmod>` : '';
  const links = Object.entries(alternates)
    .map(
      ([hreflang, href]) =>
        `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${xmlEscape(href)}"/>`,
    )
    .join('');
  return `<url><loc>${xmlEscape(loc)}</loc>${lastmodNode}${links}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;
}

export async function GET() {
  const site = await siteOrigin();
  const nodes: string[] = [];

  // Static pages have no per-page timestamp in this app; omitting lastmod is the
  // honest option — a fabricated or build-time value would be a lie to crawlers.
  for (const page of STATIC_PAGES) {
    nodes.push(urlNode(`${site}${page.path}`, null, page.changefreq, page.priority));
  }

  for (const list of LIST_PAGES) {
    const alternates = {
      tr: `${site}${list.tr}`,
      en: `${site}${list.en}`,
      de: `${site}${list.de}`,
      'x-default': `${site}${list.tr}`,
    };
    for (const prefix of [list.tr, list.en, list.de]) {
      nodes.push(urlNode(`${site}${prefix}`, null, 'daily', list.priority, alternates));
    }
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
          localized: { tr: '/etkinlikler', en: '/en/events', de: '/de/veranstaltungen' },
          changefreq: 'daily',
          priority: '0.9',
          entries: data.events,
        },
        {
          path: '/gruplar',
          localized: { tr: '/gruplar', en: '/en/groups', de: '/de/gruppen' },
          changefreq: 'weekly',
          priority: '0.7',
          entries: data.groups,
        },
        {
          path: '/isletmeler',
          localized: { tr: '/isletmeler', en: '/en/organizations', de: '/de/organisationen' },
          changefreq: 'weekly',
          priority: '0.8',
          entries: data.organizations,
        },
        {
          path: '/kampanyalar',
          localized: { tr: '/kampanyalar', en: '/en/campaigns', de: '/de/kampagnen' },
          changefreq: 'weekly',
          priority: '0.7',
          entries: data.campaigns,
        },
        // Profile and post detail routes still answer 307 on /en and /de, so they
        // are listed once, in Turkish, with no hreflang to advertise.
        {
          path: '/kullanici',
          localized: null,
          changefreq: 'weekly',
          priority: '0.6',
          entries: data.profiles,
        },
        {
          path: '/gonderi',
          localized: null,
          changefreq: 'weekly',
          priority: '0.6',
          entries: data.posts,
        },
      ];
      for (const section of sections) {
        for (const entry of section.entries) {
          const slug = encodeURIComponent(entry.slug);
          if (!section.localized) {
            nodes.push(
              urlNode(
                `${site}${section.path}/${slug}`,
                entry.updatedAt,
                section.changefreq,
                section.priority,
              ),
            );
            continue;
          }
          const { tr, en, de } = section.localized;
          const alternates = {
            tr: `${site}${tr}/${slug}`,
            en: `${site}${en}/${slug}`,
            de: `${site}${de}/${slug}`,
            'x-default': `${site}${tr}/${slug}`,
          };
          // Every locale gets its own <url> node carrying the same alternate set,
          // so a crawler can enter at any language and still see all three.
          for (const prefix of [tr, en, de]) {
            nodes.push(
              urlNode(
                `${site}${prefix}/${slug}`,
                entry.updatedAt,
                section.changefreq,
                section.priority,
                alternates,
              ),
            );
          }
        }
      }
    }
  } catch {
    // A failing API must not take the sitemap down; static pages still ship.
  }

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${nodes.join('')}</urlset>`,
    {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
}
