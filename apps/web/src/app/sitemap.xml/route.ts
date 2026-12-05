import {
  publicSitemapResponseSchema,
  publicCityListResponseSchema,
  publicDistrictListResponseSchema,
} from '@sosyospark/contracts';
import { publicApiBase } from '../../features/public/public-detail-gate';
import { siteOrigin, xmlEscape } from '../../features/public/site-origin';
import { loadPublicNews } from '../../features/news/public-news-fetch';
import { hubLastmod } from '../../features/seo/hub-lastmod';
import { ifNoneMatchSatisfied, weakEtag } from '../../features/seo/etag';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

type Entry = { slug: string; updatedAt: string };

type Section = {
  /** Turkish prefix, used as the canonical form and as the base for locales. */
  path: string;
  /** Localized prefixes for the three routes this entity renders on. */
  localized: { tr: string; en: string; de: string };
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
  { path: '/hakkimizda', changefreq: 'monthly', priority: '0.5' },
  { path: '/yardim', changefreq: 'monthly', priority: '0.4' },
  { path: '/gizlilik', changefreq: 'monthly', priority: '0.3' },
  { path: '/cerez-politikasi', changefreq: 'monthly', priority: '0.3' },
  { path: '/mesafeli-satis-sozlesmesi', changefreq: 'monthly', priority: '0.3' },
  { path: '/teslimat-ve-iade', changefreq: 'monthly', priority: '0.3' },
  { path: '/haberler', changefreq: 'daily', priority: '0.8' },
  { path: '/en/news', changefreq: 'daily', priority: '0.7' },
  { path: '/de/nachrichten-archiv', changefreq: 'daily', priority: '0.7' },
  { path: '/nobetci-eczaneler', changefreq: 'daily', priority: '0.7' },
  { path: '/en/duty-pharmacies', changefreq: 'daily', priority: '0.6' },
  { path: '/de/notdienstapotheken', changefreq: 'daily', priority: '0.6' },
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

export async function GET(request: Request) {
  const site = await siteOrigin();
  const nodes: string[] = [];

  // Static pages have no per-page timestamp in this app; omitting lastmod is the
  // honest option — a fabricated or build-time value would be a lie to crawlers.
  for (const page of STATIC_PAGES) {
    nodes.push(urlNode(`${site}${page.path}`, null, page.changefreq, page.priority));
  }

  // The three homepages. Turkish is unprefixed, so `/` cannot carry the EN and
  // DE alternates from the static list above — each language needs its own
  // <url> with the same alternate set, or the two prefixed homepages would be
  // orphans no crawler reaches.
  const homeAlternates = {
    tr: `${site}/`,
    en: `${site}/en`,
    de: `${site}/de`,
    'x-default': `${site}/`,
  };
  // The unprefixed home is the site root and keeps its trailing slash; the two
  // prefixed ones are `/en` and `/de`, exactly as their canonicals read.
  for (const path of ['/', '/en', '/de']) {
    nodes.push(urlNode(`${site}${path}`, null, 'daily', '1.0', homeAlternates));
  }
  const news = await loadPublicNews({ limit: 50 });
  for (const article of news?.entries ?? []) {
    nodes.push(urlNode(`${site}/haberler/${article.slug}`, article.updatedAt, 'weekly', '0.8'));
  }

  // City hubs: only provinces that actually hold public content, so the city set
  // cannot grow into 81 thin pages. A province with zero items has no route.
  try {
    const cityResponse = await fetch(`${publicApiBase()}/cities`, { next: { revalidate: 3600 } });
    if (cityResponse.ok) {
      const { cities } = publicCityListResponseSchema.parse(await cityResponse.json());
      for (const city of cities) {
        const slug = encodeURIComponent(city.slug);
        const alternates = {
          tr: `${site}/sehir/${slug}`,
          en: `${site}/en/city/${slug}`,
          de: `${site}/de/stadt/${slug}`,
          'x-default': `${site}/sehir/${slug}`,
        };
        for (const prefix of [`/sehir/${slug}`, `/en/city/${slug}`, `/de/stadt/${slug}`]) {
          // The hub carries the newest timestamp among its own public items, so
          // <lastmod> moves only when the page's content actually does.
          nodes.push(urlNode(`${site}${prefix}`, city.updatedAt, 'daily', '0.7', alternates));
        }
      }
    }
  } catch {
    // A failing city list must not take the sitemap down.
  }

  // District hubs, one level below the city hubs and under the same doorway rule:
  // a district with no public content has no route, so it never appears here.
  try {
    const districtResponse = await fetch(`${publicApiBase()}/districts`, {
      next: { revalidate: 3600 },
    });
    if (districtResponse.ok) {
      const { districts } = publicDistrictListResponseSchema.parse(await districtResponse.json());
      for (const district of districts) {
        const province = encodeURIComponent(district.provinceSlug);
        const slug = encodeURIComponent(district.slug);
        const alternates = {
          tr: `${site}/sehir/${province}/${slug}`,
          en: `${site}/en/city/${province}/${slug}`,
          de: `${site}/de/stadt/${province}/${slug}`,
          'x-default': `${site}/sehir/${province}/${slug}`,
        };
        for (const prefix of [
          `/sehir/${province}/${slug}`,
          `/en/city/${province}/${slug}`,
          `/de/stadt/${province}/${slug}`,
        ]) {
          nodes.push(urlNode(`${site}${prefix}`, district.updatedAt, 'weekly', '0.5', alternates));
        }
      }
    }
  } catch {
    // A failing district list must not take the sitemap down.
  }

  try {
    const response = await fetch(`${publicApiBase()}/sitemap`, {
      next: { revalidate: 3600 },
    });
    if (response.ok) {
      const data = publicSitemapResponseSchema.parse(await response.json());

      // Each hub is dated from the newest entry it actually lists, the same rule
      // the city hubs follow: <lastmod> moves only when the page's own content
      // does. A hub with no entries keeps no lastmod rather than borrowing one.
      const HUB_ENTRIES = {
        '/etkinlikler': data.events,
        '/gruplar': data.groups,
        '/isletmeler': data.organizations,
        '/kampanyalar': data.campaigns,
      } as const;
      for (const list of LIST_PAGES) {
        const alternates = {
          tr: `${site}${list.tr}`,
          en: `${site}${list.en}`,
          de: `${site}${list.de}`,
          'x-default': `${site}${list.tr}`,
        };
        const lastmod = hubLastmod(HUB_ENTRIES[list.tr as keyof typeof HUB_ENTRIES] ?? []);
        for (const prefix of [list.tr, list.en, list.de]) {
          nodes.push(urlNode(`${site}${prefix}`, lastmod, 'daily', list.priority, alternates));
        }
      }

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
        {
          path: '/kullanici',
          localized: { tr: '/kullanici', en: '/en/user', de: '/de/benutzer' },
          changefreq: 'weekly',
          priority: '0.6',
          entries: data.profiles,
        },
        {
          path: '/gonderi',
          localized: { tr: '/gonderi', en: '/en/posts', de: '/de/beitraege' },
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

  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${nodes.join('')}</urlset>`;
  const etag = weakEtag(xml);

  // The document is rebuilt per request, so without a validator a crawler
  // re-downloads the whole sitemap on every visit. The tag covers the body
  // alone: if nothing the sitemap lists has changed, it is the same tag and
  // the crawler gets a 304 with no body.
  if (ifNoneMatchSatisfied(request.headers.get('if-none-match'), etag)) {
    return new Response(null, {
      status: 304,
      headers: { ETag: etag, 'Cache-Control': 'public, max-age=3600' },
    });
  }

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      ETag: etag,
    },
  });
}
