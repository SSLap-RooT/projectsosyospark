'use client';

import Link from 'next/link';
import type { PublicListResponse } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { GuestActionProvider, GuestLink } from './guest-login-dialog';

type Kind = 'events' | 'groups' | 'organizations' | 'campaigns';

type Copy = {
  join: string;
  empty: string;
  next: string;
  events: string;
  pastEvents: string;
  pastEventsLead: string;
  upcomingEvents: string;
  groups: string;
  organizations: string;
  campaigns: string;
  leads: Record<Kind, string>;
};

const COPY: Record<Locale, Copy> = {
  tr: {
    join: 'Ücretsiz katıl',
    empty: 'Bu listede henüz içerik yok.',
    next: 'Sonraki sayfa',
    events: 'Etkinlikler',
    pastEvents: 'Geçmiş etkinlikler',
    pastEventsLead: 'Daha önce düzenlenen topluluk buluşmalarını ve etkinlik ayrıntılarını incele.',
    upcomingEvents: 'Yaklaşan etkinlikler',
    groups: 'Topluluklar',
    organizations: 'İşletmeler',
    campaigns: 'Kampanyalar',
    leads: {
      events: 'Şehrindeki yaklaşan etkinlikleri gör, katıl ve yerini ayır.',
      groups: 'İl ve ilçendeki toplulukları keşfet, ilgi alanına göre bağlantı kur.',
      organizations: 'Yakınındaki işletmeleri ve hizmetleri bul.',
      campaigns: 'İşletmelerin güncel fırsatlarını ve indirimlerini gör.',
    },
  },
  en: {
    join: 'Join for free',
    empty: 'Nothing in this list yet.',
    next: 'Next page',
    events: 'Events',
    pastEvents: 'Past events',
    pastEventsLead: 'Browse past community gatherings and event details.',
    upcomingEvents: 'Upcoming events',
    groups: 'Communities',
    organizations: 'Businesses',
    campaigns: 'Campaigns',
    leads: {
      events: 'See upcoming events near you, join and save your place.',
      groups: 'Discover communities in your province and connect over shared interests.',
      organizations: 'Find businesses and services close to you.',
      campaigns: 'See current offers and discounts from local businesses.',
    },
  },
  de: {
    join: 'Kostenlos mitmachen',
    empty: 'In dieser Liste gibt es noch nichts.',
    next: 'Nächste Seite',
    events: 'Veranstaltungen',
    pastEvents: 'Vergangene Veranstaltungen',
    pastEventsLead: 'Finde frühere Community-Treffen und Veranstaltungsdetails.',
    upcomingEvents: 'Kommende Veranstaltungen',
    groups: 'Communities',
    organizations: 'Betriebe',
    campaigns: 'Kampagnen',
    leads: {
      events: 'Sieh kommende Veranstaltungen in deiner Nähe und sichere dir deinen Platz.',
      groups: 'Entdecke Communities in deiner Provinz und knüpfe Kontakte.',
      organizations: 'Finde Betriebe und Angebote in deiner Nähe.',
      campaigns: 'Sieh aktuelle Angebote und Rabatte lokaler Betriebe.',
    },
  },
};

const PREFIX: Record<Kind, Record<Locale, string>> = {
  events: { tr: '/etkinlikler', en: '/en/events', de: '/de/veranstaltungen' },
  groups: { tr: '/gruplar', en: '/en/groups', de: '/de/gruppen' },
  organizations: { tr: '/isletmeler', en: '/en/organizations', de: '/de/organisationen' },
  campaigns: { tr: '/kampanyalar', en: '/en/campaigns', de: '/de/kampagnen' },
};

/**
 * Anonymous list page. Every card is a real link to a detail route that answers
 * 200 for the same audience, and pagination is a crawlable link — not a button —
 * so a crawler can walk the whole set from the homepage.
 */
export function PublicListPage({
  locale,
  kind,
  data,
  pastEvents = false,
}: {
  locale: Locale;
  kind: Kind;
  data: PublicListResponse;
  pastEvents?: boolean;
}) {
  const copy = COPY[locale];
  const base = PREFIX[kind][locale];
  const title = pastEvents ? copy.pastEvents : copy[kind];
  const listPath = pastEvents ? `${base}?timing=past` : base;
  return (
    <GuestActionProvider locale={locale} returnPath={listPath}>
      <div className="ss-page plist-page">
        <header className="ss-head">
          <h1 className="ss-head__title">{title}</h1>
          <p className="ss-head__lead">{pastEvents ? copy.pastEventsLead : copy.leads[kind]}</p>
          <GuestLink className="ss-button ss-button--primary">{copy.join}</GuestLink>
          {kind === 'events' ? (
            <Link
              className="ss-button ss-button--secondary"
              href={pastEvents ? base : `${base}?timing=past`}
            >
              {pastEvents ? copy.upcomingEvents : copy.pastEvents}
            </Link>
          ) : null}
        </header>

        {data.entries.length ? (
          <ul className="plist-grid">
            {data.entries.map((entry, index) => (
              <li key={entry.slug} className="plist-card">
                <Link className="plist-card__link" href={`${base}/${entry.slug}`}>
                  {entry.imageUrl ? (
                    <img
                      className="plist-card__img"
                      src={entry.imageUrl}
                      alt=""
                      // The first card's cover is the page's LCP element on a
                      // phone. Lazy-loading it made the browser wait for layout
                      // before even requesting it, so it loads eagerly and at
                      // high priority; the rest stay lazy.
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
        ) : (
          <p className="plist-empty">{copy.empty}</p>
        )}

        {data.nextCursor ? (
          <nav className="plist-pager" aria-label={copy.next}>
            <Link
              className="ss-button ss-button--secondary"
              href={`${listPath}${pastEvents ? '&' : '?'}cursor=${encodeURIComponent(data.nextCursor)}`}
            >
              {copy.next}
            </Link>
          </nav>
        ) : null}
      </div>
    </GuestActionProvider>
  );
}
