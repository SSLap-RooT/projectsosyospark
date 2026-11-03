'use client';

import Link from 'next/link';
import type { PublicDistrict, PublicListResponse } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { GuestActionProvider, GuestLink } from './guest-login-dialog';

type Copy = {
  join: string;
  events: string;
  groups: string;
  organizations: string;
  campaigns: string;
  all: string;
  empty: string;
  province: string;
};

const COPY: Record<Locale, Copy> = {
  tr: {
    join: 'Ücretsiz katıl',
    events: 'Etkinlikler',
    groups: 'Topluluklar',
    organizations: 'İşletmeler',
    campaigns: 'Kampanyalar',
    all: 'Tümünü gör',
    empty: 'Bu ilçede henüz içerik yok.',
    province: 'İl',
  },
  en: {
    join: 'Join for free',
    events: 'Events',
    groups: 'Communities',
    organizations: 'Businesses',
    campaigns: 'Campaigns',
    all: 'See all',
    empty: 'Nothing in this district yet.',
    province: 'Province',
  },
  de: {
    join: 'Kostenlos mitmachen',
    events: 'Veranstaltungen',
    groups: 'Communities',
    organizations: 'Betriebe',
    campaigns: 'Kampagnen',
    all: 'Alle ansehen',
    empty: 'In diesem Bezirk gibt es noch nichts.',
    province: 'Provinz',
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

const DETAIL = LIST;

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
 * District hub. Sits one level below the province hub and exists only for
 * districts that hold real content, so the district set cannot become a field of
 * thin pages. Every section is backed by rows filtered to this district, and the
 * province is shown as a breadcrumb back up the hierarchy.
 */
export function PublicDistrictPage({
  locale,
  district,
  events,
  groups,
  organizations,
  campaigns,
}: {
  locale: Locale;
  district: PublicDistrict;
  events: PublicListResponse;
  groups: PublicListResponse;
  organizations: PublicListResponse;
  campaigns: PublicListResponse;
}) {
  const copy = COPY[locale];
  const base = BASE[locale];
  const lists = LIST[locale];
  const empty =
    !events.entries.length &&
    !groups.entries.length &&
    !organizations.entries.length &&
    !campaigns.entries.length;

  return (
    <GuestActionProvider
      locale={locale}
      returnPath={`${base}/${district.provinceSlug}/${district.slug}`}
    >
      <div className="plist-page">
        <header className="ss-head">
          <p className="ss-caption">
            <Link className="ss-link" href={`${base}/${district.provinceSlug}`}>
              {district.provinceName}
            </Link>
          </p>
          <h1 className="ss-head__title">{district.name}</h1>
          <p className="ss-head__lead">
            {copy.events}: {district.counts.events} · {copy.groups}: {district.counts.groups} ·{' '}
            {copy.organizations}: {district.counts.organizations} · {copy.campaigns}:{' '}
            {district.counts.campaigns}
          </p>
          <GuestLink className="ss-button ss-button--primary">{copy.join}</GuestLink>
        </header>

        {empty ? <p className="plist-empty">{copy.empty}</p> : null}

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
      </div>
    </GuestActionProvider>
  );
}
