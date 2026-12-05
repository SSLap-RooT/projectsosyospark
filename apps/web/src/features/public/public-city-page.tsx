'use client';

import Link from 'next/link';
import type {
  PublicCity,
  PublicDistrict,
  PublicListResponse,
  PublicNewsCard,
} from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { GuestActionProvider, GuestLink } from './guest-login-dialog';
import { PublicNewsSection } from '../news/public-news';

type Copy = {
  join: string;
  events: string;
  groups: string;
  organizations: string;
  campaigns: string;
  posts: string;
  all: string;
  empty: string;
  districts: string;
};

const COPY: Record<Locale, Copy> = {
  tr: {
    join: 'Ücretsiz katıl',
    events: 'Etkinlikler',
    groups: 'Topluluklar',
    organizations: 'İşletmeler',
    campaigns: 'Kampanyalar',
    posts: 'Gönderiler',
    all: 'Tümünü gör',
    empty: 'Bu şehirde henüz içerik yok.',
    districts: 'İlçeler',
  },
  en: {
    join: 'Join for free',
    events: 'Events',
    groups: 'Communities',
    organizations: 'Businesses',
    campaigns: 'Campaigns',
    posts: 'Posts',
    all: 'See all',
    empty: 'Nothing in this city yet.',
    districts: 'Districts',
  },
  de: {
    join: 'Kostenlos mitmachen',
    events: 'Veranstaltungen',
    groups: 'Communities',
    organizations: 'Betriebe',
    campaigns: 'Kampagnen',
    posts: 'Beiträge',
    all: 'Alle ansehen',
    empty: 'In dieser Stadt gibt es noch nichts.',
    districts: 'Bezirke',
  },
};

const BASE: Record<Locale, string> = { tr: '/sehir', en: '/en/city', de: '/de/stadt' };

const LIST: Record<
  Locale,
  { events: string; groups: string; organizations: string; campaigns: string }
> = {
  tr: {
    events: '/etkinlikler',
    groups: '/gruplar',
    organizations: '/isletmeler',
    campaigns: '/kampanyalar',
  },
  en: {
    events: '/en/events',
    groups: '/en/groups',
    organizations: '/en/organizations',
    campaigns: '/en/campaigns',
  },
  de: {
    events: '/de/veranstaltungen',
    groups: '/de/gruppen',
    organizations: '/de/organisationen',
    campaigns: '/de/kampagnen',
  },
};

const DETAIL: Record<
  Locale,
  { events: string; groups: string; organizations: string; campaigns: string }
> = LIST;

function Section({
  title,
  href,
  allLabel,
  entries,
  base,
}: {
  title: string;
  href: string;
  allLabel: string;
  entries: PublicListResponse['entries'];
  base: string;
}) {
  if (!entries.length) return null;
  return (
    <section className="plist-page">
      <div className="pcity-head">
        <h2 className="pcity-h2">{title}</h2>
        <Link className="ss-link" href={href}>
          {allLabel}
        </Link>
      </div>
      <ul className="plist-grid">
        {entries.map((entry, index) => (
          <li key={entry.slug} className="plist-card">
            <Link className="plist-card__link" href={`${base}/${entry.slug}`}>
              {entry.imageUrl ? (
                <img
                  className="plist-card__img"
                  src={entry.imageUrl}
                  alt=""
                  loading={index === 0 ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                  width={1200}
                  height={675}
                />
              ) : (
                <span className="plist-card__img plist-card__img--empty" aria-hidden="true" />
              )}
              <span className="plist-card__body">
                <span className="plist-card__title">{entry.title}</span>
                {entry.meta ? <span className="plist-card__meta">{entry.meta}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Province hub. Every section is backed by real rows, and the province is only
 * reachable when it holds content — that is what keeps 81 provinces from turning
 * into 81 thin pages.
 */
export function PublicCityPage({
  locale,
  city,
  events,
  groups,
  organizations,
  campaigns,
  districts,
  news = [],
}: {
  locale: Locale;
  city: PublicCity;
  events: PublicListResponse;
  groups: PublicListResponse;
  organizations: PublicListResponse;
  campaigns: PublicListResponse;
  /** Districts of this province that hold content. Empty districts have no hub. */
  districts?: PublicDistrict[];
  news?: PublicNewsCard[];
}) {
  const copy = COPY[locale];
  const base = BASE[locale];
  const lists = LIST[locale];
  const empty =
    !events.entries.length &&
    !groups.entries.length &&
    !organizations.entries.length &&
    !campaigns.entries.length &&
    !news.length;

  return (
    <GuestActionProvider locale={locale} returnPath={`${base}/${city.slug}`}>
      <div className="plist-page">
        <header className="ss-head">
          <h1 className="ss-head__title">{city.name}</h1>
          <p className="ss-head__lead">
            {copy.events}: {city.counts.events} · {copy.groups}: {city.counts.groups} ·{' '}
            {copy.organizations}: {city.counts.organizations} · {copy.campaigns}:{' '}
            {city.counts.campaigns}
          </p>
          <GuestLink className="ss-button ss-button--primary">{copy.join}</GuestLink>
        </header>

        {empty ? <p className="plist-empty">{copy.empty}</p> : null}
        <PublicNewsSection items={news} locale={locale} province={city.slug} />

        <Section
          title={copy.events}
          href={lists.events}
          allLabel={copy.all}
          entries={events.entries}
          base={DETAIL[locale].events}
        />
        <Section
          title={copy.groups}
          href={lists.groups}
          allLabel={copy.all}
          entries={groups.entries}
          base={DETAIL[locale].groups}
        />
        <Section
          title={copy.organizations}
          href={lists.organizations}
          allLabel={copy.all}
          entries={organizations.entries}
          base={DETAIL[locale].organizations}
        />
        <Section
          title={copy.campaigns}
          href={lists.campaigns}
          allLabel={copy.all}
          entries={campaigns.entries}
          base={DETAIL[locale].campaigns}
        />

        {districts?.length ? (
          <section className="plist-page">
            <div className="pcity-head">
              <h2 className="pcity-h2">{copy.districts}</h2>
            </div>
            <ul className="plist-districts">
              {districts.map((district) => (
                <li key={district.slug}>
                  <Link
                    className="ss-link"
                    href={`${base}/${encodeURIComponent(city.slug)}/${encodeURIComponent(district.slug)}`}
                  >
                    {district.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </GuestActionProvider>
  );
}
