import type { PublicCity } from '@sosyospark/contracts';
import type { Metadata } from 'next';
import type { Locale } from '../locale';
import {
  campaignPath,
  eventPath,
  groupPath,
  organizationPath,
  postPath,
  publicUserPath,
} from '../auth/routes';

/**
 * One place for public metadata so no page re-invents canonical/OG/Twitter and
 * the three locales cannot drift apart. Every detail route calls this instead
 * of hand-writing its own `generateMetadata` return.
 */
export type PublicEntityKind = 'event' | 'group' | 'organization' | 'campaign' | 'profile' | 'post';

/**
 * Kinds whose /en and /de routes render for an anonymous visitor. All six do
 * now, so each may advertise itself as an alternate in every locale.
 */
const LOCALIZED: Record<PublicEntityKind, boolean> = {
  event: true,
  group: true,
  organization: true,
  campaign: true,
  profile: true,
  post: true,
};

const OG_LOCALE: Record<Locale, string> = { tr: 'tr_TR', en: 'en_US', de: 'de_DE' };

export function entityPath(kind: PublicEntityKind, locale: Locale, slug: string): string {
  if (kind === 'event') return eventPath(locale, slug);
  if (kind === 'group') return groupPath(locale, slug);
  if (kind === 'organization') return organizationPath(locale, slug);
  if (kind === 'campaign') return campaignPath(locale, slug);
  if (kind === 'profile') return publicUserPath(locale, slug);
  return postPath(locale, slug);
}

/** Canonical for the current locale, or the Turkish URL when only TR renders. */
export function canonicalFor(kind: PublicEntityKind, locale: Locale, slug: string): string {
  return entityPath(kind, LOCALIZED[kind] ? locale : 'tr', slug);
}

function languagesFor(kind: PublicEntityKind, slug: string): Record<string, string> | undefined {
  if (!LOCALIZED[kind]) return undefined;
  const tr = entityPath(kind, 'tr', slug);
  return {
    tr,
    en: entityPath(kind, 'en', slug),
    de: entityPath(kind, 'de', slug),
    'x-default': tr,
  };
}

/** List kinds that have a real public route in every locale. */
export type PublicListKind = 'events' | 'groups' | 'organizations' | 'campaigns';

const LIST_PATH: Record<PublicListKind, Record<Locale, string>> = {
  events: { tr: '/etkinlikler', en: '/en/events', de: '/de/veranstaltungen' },
  groups: { tr: '/gruplar', en: '/en/groups', de: '/de/gruppen' },
  organizations: {
    tr: '/isletmeler',
    en: '/en/organizations',
    de: '/de/organisationen',
  },
  campaigns: { tr: '/kampanyalar', en: '/en/campaigns', de: '/de/kampagnen' },
};

/**
 * Metadata for a paginated list. `page` is the opaque cursor: page one is the
 * canonical list URL, later pages canonicalise to themselves so their entries
 * are not folded into the first page.
 */
export function buildListMetadata(input: {
  kind: PublicListKind;
  locale: Locale;
  title: string;
  description: string;
  page?: string | undefined;
  timing?: 'past' | undefined;
}): Metadata {
  const withPage = (locale: Locale, page?: string) => {
    const base = LIST_PATH[input.kind][locale];
    const params = new URLSearchParams();
    if (input.timing) params.set('timing', input.timing);
    if (page) params.set('cursor', page);
    return params.size ? `${base}?${params}` : base;
  };
  const canonical = withPage(input.locale, input.page);
  const languages = {
    tr: withPage('tr'),
    en: withPage('en'),
    de: withPage('de'),
    'x-default': withPage('tr'),
  };
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical, languages },
    openGraph: {
      title: input.title,
      description: input.description,
      url: canonical,
      siteName: 'SosyoSpark',
      type: 'website',
      locale: OG_LOCALE[input.locale],
    },
    twitter: { card: 'summary', title: input.title, description: input.description },
  };
}

/** The homepage, one per locale. Turkish is unprefixed, as everywhere else. */
const HOME_PATH: Record<Locale, string> = { tr: '/', en: '/en', de: '/de' };

/**
 * Metadata for a homepage.
 *
 * `/en` and `/de` are real pages now, so the homepage carries the full alternate
 * set like every other localized route. `x-default` points at the Turkish home,
 * which is the language the site defaults to for an unknown visitor.
 */
export function buildHomeMetadata(input: {
  locale: Locale;
  title: string;
  description: string;
}): Metadata {
  const canonical = HOME_PATH[input.locale];
  const languages = {
    tr: HOME_PATH.tr,
    en: HOME_PATH.en,
    de: HOME_PATH.de,
    'x-default': HOME_PATH.tr,
  };
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical, languages },
    openGraph: {
      title: input.title,
      description: input.description,
      url: canonical,
      siteName: 'SosyoSpark',
      type: 'website',
      locale: OG_LOCALE[input.locale],
    },
    twitter: { card: 'summary_large_image', title: input.title, description: input.description },
  };
}

const CITY_PATH: Record<Locale, (slug: string) => string> = {
  tr: (slug) => `/sehir/${encodeURIComponent(slug)}`,
  en: (slug) => `/en/city/${encodeURIComponent(slug)}`,
  de: (slug) => `/de/stadt/${encodeURIComponent(slug)}`,
};

/**
 * Metadata for a province hub. Each city is localized in all three locales, so
 * it carries its own canonical plus the full alternate set.
 */
export function buildCityMetadata(input: {
  locale: Locale;
  slug: string;
  name: string;
  counts: Pick<PublicCity['counts'], 'events' | 'groups' | 'organizations' | 'campaigns' | 'news'>;
}): Metadata {
  const canonical = CITY_PATH[input.locale](input.slug);
  const languages = {
    tr: CITY_PATH.tr(input.slug),
    en: CITY_PATH.en(input.slug),
    de: CITY_PATH.de(input.slug),
    'x-default': CITY_PATH.tr(input.slug),
  };
  const parts: string[] = [];
  if (input.counts.events) parts.push(`${input.counts.events} etkinlik`);
  if (input.counts.groups) parts.push(`${input.counts.groups} topluluk`);
  if (input.counts.organizations) parts.push(`${input.counts.organizations} işletme`);
  if (input.counts.campaigns) parts.push(`${input.counts.campaigns} kampanya`);
  if (input.counts.news) parts.push(`${input.counts.news} haber`);
  const title = `${input.name} etkinlik, topluluk ve işletmeler`;
  const description = `${input.name} için SosyoSpark'ta ${parts.join(', ')}. Yaklaşan etkinlikleri, toplulukları ve yerel işletmeleri keşfet.`;
  return {
    title,
    description: description.slice(0, 160),
    alternates: { canonical, languages },
    openGraph: {
      title,
      description: description.slice(0, 160),
      url: canonical,
      siteName: 'SosyoSpark',
      type: 'website',
      locale: OG_LOCALE[input.locale],
    },
    twitter: { card: 'summary', title, description: description.slice(0, 160) },
  };
}

const DISTRICT_PATH: Record<Locale, (province: string, district: string) => string> = {
  tr: (province, district) =>
    `/sehir/${encodeURIComponent(province)}/${encodeURIComponent(district)}`,
  en: (province, district) =>
    `/en/city/${encodeURIComponent(province)}/${encodeURIComponent(district)}`,
  de: (province, district) =>
    `/de/stadt/${encodeURIComponent(province)}/${encodeURIComponent(district)}`,
};

/**
 * Metadata for a district hub. Nested under its province in every locale, and
 * carrying the same full alternate set as the province hub above it, so the two
 * levels cannot disagree about which URL is canonical.
 */
export function buildDistrictMetadata(input: {
  locale: Locale;
  provinceSlug: string;
  provinceName: string;
  slug: string;
  name: string;
  counts: { events: number; groups: number; organizations: number; campaigns: number };
}): Metadata {
  const canonical = DISTRICT_PATH[input.locale](input.provinceSlug, input.slug);
  const languages = {
    tr: DISTRICT_PATH.tr(input.provinceSlug, input.slug),
    en: DISTRICT_PATH.en(input.provinceSlug, input.slug),
    de: DISTRICT_PATH.de(input.provinceSlug, input.slug),
    'x-default': DISTRICT_PATH.tr(input.provinceSlug, input.slug),
  };
  const parts: string[] = [];
  if (input.counts.events) parts.push(`${input.counts.events} etkinlik`);
  if (input.counts.groups) parts.push(`${input.counts.groups} topluluk`);
  if (input.counts.organizations) parts.push(`${input.counts.organizations} işletme`);
  if (input.counts.campaigns) parts.push(`${input.counts.campaigns} kampanya`);
  const place = `${input.name}, ${input.provinceName}`;
  const title = `${place} etkinlik, topluluk ve işletmeler`;
  const description = `${place} için SosyoSpark'ta ${parts.join(', ')}. Yaklaşan etkinlikleri, toplulukları ve yerel işletmeleri keşfet.`;
  return {
    title,
    description: description.slice(0, 160),
    alternates: { canonical, languages },
    openGraph: {
      title,
      description: description.slice(0, 160),
      url: canonical,
      siteName: 'SosyoSpark',
      type: 'website',
      locale: OG_LOCALE[input.locale],
    },
    twitter: { card: 'summary', title, description: description.slice(0, 160) },
  };
}

export function buildEntityMetadata(input: {
  kind: PublicEntityKind;
  locale: Locale;
  slug: string;
  title: string;
  description: string;
  location?: { provinceName: string; districtName: string | null };
  image?: string | null;
  type?: 'website' | 'article' | 'profile';
}): Metadata {
  const canonical = canonicalFor(input.kind, input.locale, input.slug);
  const languages = languagesFor(input.kind, input.slug);
  const location = input.location
    ? [input.location.districtName, input.location.provinceName].filter(Boolean).join(', ')
    : '';
  const description = [location, input.description.replace(/\s+/g, ' ').trim()]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 160);
  const images = input.image ? [input.image] : undefined;
  return {
    title: input.title,
    description,
    alternates: { canonical, ...(languages ? { languages } : {}) },
    openGraph: {
      title: input.title,
      description,
      url: canonical,
      siteName: 'SosyoSpark',
      type: input.type ?? 'website',
      locale: OG_LOCALE[input.locale],
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? 'summary_large_image' : 'summary',
      title: input.title,
      description,
      ...(images ? { images } : {}),
    },
  };
}

/**
 * Profile pages without a bio used to fall back to the bare display name, which
 * gives a crawler nothing to distinguish one profile from another. A member's
 * city and join year are public on the page already, so they can carry the
 * description until the member writes a real bio.
 */
export function profileDescription(input: {
  locale: Locale;
  displayName: string;
  bio: string | null;
  provinceName?: string | null;
  memberSince?: string | null;
}): string {
  const bio = (input.bio ?? '').trim();
  if (bio) return bio.slice(0, 160);
  const year = input.memberSince ? new Date(input.memberSince).getUTCFullYear() : null;
  const place = input.provinceName ?? null;
  if (input.locale === 'en') {
    const tail = place ? ` from ${place}` : '';
    const since = year ? ` Member since ${year}.` : '';
    return `${input.displayName} is on SosyoSpark${tail}.${since} See their public posts, events and communities.`.slice(
      0,
      160,
    );
  }
  if (input.locale === 'de') {
    const tail = place ? ` aus ${place}` : '';
    const since = year ? ` Mitglied seit ${year}.` : '';
    return `${input.displayName} ist auf SosyoSpark${tail}.${since} Öffentliche Beiträge, Veranstaltungen und Gruppen ansehen.`.slice(
      0,
      160,
    );
  }
  const tail = place ? `, ${place}` : '';
  const since = year ? ` ${year} yılından beri üye.` : '';
  return `${input.displayName}${tail} SosyoSpark'ta.${since} Herkese açık gönderilerini, etkinliklerini ve topluluklarını keşfet.`.slice(
    0,
    160,
  );
}

type JsonLd = Record<string, unknown>;

/** Strip undefined/null so the emitted JSON-LD carries no empty fields. */
function compact(value: JsonLd): JsonLd {
  const out: JsonLd = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined || entry === '') continue;
    out[key] = entry;
  }
  return out;
}

/** Absolute, locale-correct URL for a JSON-LD node — matches the canonical rule. */
function absoluteUrl(origin: string, kind: PublicEntityKind, locale: Locale, slug: string): string {
  return `${origin}${canonicalFor(kind, locale, slug)}`;
}

export function organizationNode(name = 'SosyoSpark'): JsonLd {
  return {
    '@type': 'Organization',
    name,
    url: 'https://sosyospark.com',
  };
}

export function eventJsonLd(input: {
  origin: string;
  locale: Locale;
  slug: string;
  name: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venueName: string | null;
  addressText: string | null;
  provinceName: string;
  districtName: string | null;
  image: string | null;
  organizerName: string;
}): JsonLd {
  const url = absoluteUrl(input.origin, 'event', input.locale, input.slug);
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: input.name,
    description: input.description,
    startDate: input.startsAt,
    endDate: input.endsAt,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url,
    ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
    location: compact({
      '@type': 'Place',
      name: input.venueName ?? input.districtName ?? input.provinceName,
      address: compact({
        '@type': 'PostalAddress',
        addressLocality: input.districtName ?? input.provinceName,
        addressRegion: input.provinceName,
        addressCountry: 'TR',
        streetAddress: input.addressText,
      }),
    }),
    organizer: compact({ '@type': 'Organization', name: input.organizerName }),
  });
}

export function placeJsonLd(input: {
  origin: string;
  locale: Locale;
  slug: string;
  name: string;
  description: string | null;
  addressText: string | null;
  provinceName: string;
  districtName: string;
  image: string | null;
  phone: string | null;
  website: string | null;
}): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: input.name,
    url: absoluteUrl(input.origin, 'organization', input.locale, input.slug),
    ...(input.description ? { description: input.description } : {}),
    ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
    ...(input.phone ? { telephone: input.phone } : {}),
    ...(input.website ? { sameAs: [input.website] } : {}),
    address: compact({
      '@type': 'PostalAddress',
      addressLocality: input.districtName,
      addressRegion: input.provinceName,
      addressCountry: 'TR',
      streetAddress: input.addressText,
    }),
  });
}

export function groupJsonLd(input: {
  origin: string;
  locale: Locale;
  slug: string;
  name: string;
  description: string;
  image: string | null;
}): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.origin, 'group', input.locale, input.slug),
    ...(input.image ? { logo: `${input.origin}${input.image}` } : {}),
  });
}

export function profileJsonLd(input: {
  origin: string;
  locale: Locale;
  username: string;
  displayName: string;
  description: string | null;
  image: string | null;
  dateCreated: string;
}): JsonLd {
  const url = absoluteUrl(input.origin, 'profile', input.locale, input.username);
  return compact({
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url,
    dateCreated: input.dateCreated,
    mainEntity: compact({
      '@type': 'Person',
      '@id': `${url}#person`,
      name: input.displayName,
      alternateName: input.username,
      url,
      description: input.description,
      ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
    }),
  });
}

export function articleJsonLd(input: {
  origin: string;
  locale: Locale;
  publicId: string;
  headline: string;
  body: string;
  publishedAt: string;
  authorName: string;
  image: string | null;
}): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'SocialMediaPosting',
    headline: input.headline,
    articleBody: input.body,
    datePublished: input.publishedAt,
    url: absoluteUrl(input.origin, 'post', input.locale, input.publicId),
    ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
    author: { '@type': 'Person', name: input.authorName },
  });
}

/**
 * The percentage a `benefitText` states, or `null` when it states none.
 *
 * Campaigns carry no price and no discount field: the operator writes the
 * benefit as prose ("İkinci kahvede %30 indirim"). Structured data may only
 * repeat a number the page already shows, so the figure is parsed out of that
 * sentence and dropped when there isn't one — never invented, and never turned
 * into a price.
 */
export function discountFromBenefitText(benefitText: string): number | null {
  const match = /%\s*(\d{1,3})(?:[.,](\d{1,2}))?/.exec(benefitText);
  if (!match) return null;
  const value = Number(`${match[1]}.${match[2] ?? '0'}`);
  return Number.isFinite(value) && value > 0 && value <= 100 ? value : null;
}

/** Whether the campaign is still redeemable at `now`, per its own status and window. */
function offerAvailability(status: string, endsAt: string, now: Date): 'InStock' | 'SoldOut' {
  if (status !== 'active') return 'SoldOut';
  return new Date(endsAt) > now ? 'InStock' : 'SoldOut';
}

export function offerJsonLd(input: {
  origin: string;
  locale: Locale;
  publicId: string;
  title: string;
  description: string;
  organizationName: string;
  image: string | null;
  benefitText: string;
  status: string;
  endsAt: string;
  /** Injected so the caller's clock, not the test's, decides availability. */
  now?: Date;
}): JsonLd {
  const discount = discountFromBenefitText(input.benefitText);
  const now = input.now ?? new Date();
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name: input.title,
    description: input.description,
    url: absoluteUrl(input.origin, 'campaign', input.locale, input.publicId),
    ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
    // Without these a search engine cannot tell a live campaign from an expired
    // one, and kept showing "expired" offers as available.
    validThrough: input.endsAt,
    availability: `https://schema.org/${offerAvailability(input.status, input.endsAt, now)}`,
    seller: { '@type': 'Organization', name: input.organizationName },
    ...(discount !== null
      ? {
          // The only figure the page itself states, repeated rather than derived
          // into a price the platform does not have.
          discount: { '@type': 'QuantitativeValue', value: discount, unitText: 'percent' },
        }
      : {}),
  });
}

/**
 * The site itself, declared once in the root layout.
 *
 * Every detail page already describes its own entity, but nothing told a search
 * engine what "SosyoSpark" is or that the three language sites are one site.
 * There is no `SearchAction`: /kesfet is the in-app discovery page, a signed-in
 * feed rather than a query endpoint (`robots: noindex`), so advertising it as
 * a site search target would promise behaviour the URL does not have.
 */
export function siteJsonLd(input: { origin: string }): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${input.origin}/#organization`,
        name: 'SosyoSpark',
        url: input.origin,
        logo: `${input.origin}/icons/icon-512.png`,
      },
      {
        '@type': 'WebSite',
        '@id': `${input.origin}/#website`,
        name: 'SosyoSpark',
        url: input.origin,
        inLanguage: ['tr', 'en', 'de'],
        publisher: { '@id': `${input.origin}/#organization` },
      },
    ],
  };
}
