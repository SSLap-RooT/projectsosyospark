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
 * Kinds whose /en and /de routes already render for an anonymous visitor. Only
 * these may advertise themselves as alternates; profile and post still answer
 * 307 on /en and /de, so they stay TR-canonical without hreflang.
 */
const LOCALIZED: Record<PublicEntityKind, boolean> = {
  event: true,
  group: true,
  organization: true,
  campaign: true,
  profile: false,
  post: false,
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
  campaigns: { tr: '/kampanyalar', en: '/en/campaigns', de: '/de/kampanyalar' },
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
}): Metadata {
  const base = LIST_PATH[input.kind][input.locale];
  const canonical = input.page ? `${base}?cursor=${encodeURIComponent(input.page)}` : base;
  const languages = {
    tr: LIST_PATH[input.kind].tr,
    en: LIST_PATH[input.kind].en,
    de: LIST_PATH[input.kind].de,
    'x-default': LIST_PATH[input.kind].tr,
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

export function buildEntityMetadata(input: {
  kind: PublicEntityKind;
  locale: Locale;
  slug: string;
  title: string;
  description: string;
  image?: string | null;
  type?: 'website' | 'article' | 'profile';
}): Metadata {
  const canonical = canonicalFor(input.kind, input.locale, input.slug);
  const languages = languagesFor(input.kind, input.slug);
  const description = input.description.slice(0, 160);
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
}): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: input.displayName,
    url: absoluteUrl(input.origin, 'profile', input.locale, input.username),
    ...(input.description ? { description: input.description } : {}),
    ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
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

export function offerJsonLd(input: {
  origin: string;
  locale: Locale;
  publicId: string;
  title: string;
  description: string;
  organizationName: string;
  image: string | null;
}): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name: input.title,
    description: input.description,
    url: absoluteUrl(input.origin, 'campaign', input.locale, input.publicId),
    ...(input.image ? { image: `${input.origin}${input.image}` } : {}),
    seller: { '@type': 'Organization', name: input.organizationName },
  });
}
