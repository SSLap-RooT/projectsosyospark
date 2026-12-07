'use client';

import { PublicWeekly } from '../neighborhoods/weekly';
import Link from 'next/link';
import type { PublicHomeItem, PublicHomeResponse, PublicNewsCard } from '@sosyospark/contracts';
import { IconCalendar, IconGroups, IconMapPin } from '../../components/icons';
import { campaignPath, eventPath, groupPath, organizationPath } from '../auth/routes';
import { buildProvincePath, type Locale } from '../locale';
import { GuestActionProvider, GuestLink } from './guest-login-dialog';
import { PublicNewsSection } from '../news/public-news';

type Copy = {
  eyebrow: string;
  title: string;
  lead: string;
  join: string;
  events: string;
  groups: string;
  organizations: string;
  campaigns: string;
  cities: string;
  empty: string;
  totals: (totals: PublicHomeResponse['totals']) => string;
  statEvents: string;
  statGroups: string;
  statOrganizations: string;
  statProfiles: string;
};

const COPY: Record<Locale, Copy> = {
  tr: {
    eyebrow: 'Türkiye genelinde yerel sosyal ağ',
    title: 'Yaşadığın yerde ne oluyor, keşfet',
    lead: 'İl ve ilçendeki etkinlikleri, toplulukları ve işletmeleri gör; katıl, takip et, bağlantı kur.',
    join: 'Ücretsiz katıl',
    events: 'Yaklaşan etkinlikler',
    groups: 'Topluluklar',
    organizations: 'İşletmeler',
    campaigns: 'Kampanyalar',
    cities: 'Şehirler',
    empty: 'Bu bölümde henüz içerik yok.',
    totals: (t) =>
      `${t.events} etkinlik · ${t.groups} topluluk · ${t.organizations} işletme · ${t.profiles} üye`,
    statEvents: 'etkinlik',
    statGroups: 'topluluk',
    statOrganizations: 'işletme',
    statProfiles: 'üye',
  },
  en: {
    eyebrow: 'Local social network across Türkiye',
    title: 'See what is happening where you live',
    lead: 'Find events, communities and businesses in your province and district. Join, follow, connect.',
    join: 'Join for free',
    events: 'Upcoming events',
    groups: 'Communities',
    organizations: 'Businesses',
    campaigns: 'Campaigns',
    cities: 'Cities',
    empty: 'Nothing here yet.',
    totals: (t) =>
      `${t.events} events · ${t.groups} communities · ${t.organizations} businesses · ${t.profiles} members`,
    statEvents: 'events',
    statGroups: 'communities',
    statOrganizations: 'businesses',
    statProfiles: 'members',
  },
  de: {
    eyebrow: 'Lokales soziales Netzwerk in der ganzen Türkei',
    title: 'Sieh, was dort los ist, wo du wohnst',
    lead: 'Entdecke Veranstaltungen, Communities und Betriebe in deiner Provinz und deinem Bezirk.',
    join: 'Kostenlos mitmachen',
    events: 'Kommende Veranstaltungen',
    groups: 'Communities',
    organizations: 'Betriebe',
    campaigns: 'Kampagnen',
    cities: 'Städte',
    empty: 'Hier gibt es noch nichts.',
    totals: (t) =>
      `${t.events} Veranstaltungen · ${t.groups} Communities · ${t.organizations} Betriebe · ${t.profiles} Mitglieder`,
    statEvents: 'Veranstaltungen',
    statGroups: 'Communities',
    statOrganizations: 'Betriebe',
    statProfiles: 'Mitglieder',
  },
};

const LIST_HREF: Record<
  'events' | 'groups' | 'organizations' | 'campaigns',
  Record<Locale, string>
> = {
  events: { tr: '/etkinlikler', en: '/en/events', de: '/de/veranstaltungen' },
  groups: { tr: '/gruplar', en: '/en/groups', de: '/de/gruppen' },
  organizations: { tr: '/isletmeler', en: '/en/organizations', de: '/de/organisationen' },
  campaigns: { tr: '/kampanyalar', en: '/en/campaigns', de: '/de/kampagnen' },
};

function hrefFor(kind: keyof PublicHomeResponse, locale: Locale, slug: string): string {
  if (kind === 'events') return eventPath(locale, slug);
  if (kind === 'groups') return groupPath(locale, slug);
  if (kind === 'organizations') return organizationPath(locale, slug);
  return campaignPath(locale, slug);
}

function Section({
  title,
  items,
  kind,
  locale,
}: {
  title: string;
  items: PublicHomeItem[];
  kind: 'events' | 'groups' | 'organizations' | 'campaigns';
  locale: Locale;
}) {
  if (!items.length) return null;
  return (
    <section className="home-section">
      <h2 className="home-section__title">
        <Link className="home-section__more" href={LIST_HREF[kind][locale]}>
          {title}
        </Link>
      </h2>
      <ul className="home-grid">
        {items.map((item) => (
          <li key={item.slug} className="home-card">
            <Link className="home-card__link" href={hrefFor(kind, locale, item.slug)}>
              {item.imageUrl ? (
                <img
                  className="home-card__img"
                  src={item.imageUrl}
                  alt=""
                  loading="lazy"
                  width={1200}
                  height={675}
                />
              ) : (
                <span className="home-card__img home-card__img--empty" aria-hidden="true" />
              )}
              <span className="home-card__body">
                <span className="home-card__title">{item.title}</span>
                {item.meta ? <span className="home-card__meta">{item.meta}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PublicHomePage({
  locale,
  data,
  news = [],
}: {
  locale: Locale;
  data: PublicHomeResponse;
  news?: PublicNewsCard[];
}) {
  const copy = COPY[locale];
  return (
    <GuestActionProvider locale={locale} returnPath="/">
      <div className="home-page">
        <header className="home-hero">
          <p className="home-hero__eyebrow">
            <IconMapPin size={14} />
            <span>{copy.eyebrow}</span>
          </p>
          <h1 className="home-hero__title">{copy.title}</h1>
          <p className="home-hero__lead">{copy.lead}</p>
          <GuestLink className="ss-button ss-button--primary">{copy.join}</GuestLink>
          <dl className="home-stats">
            <div className="home-stat">
              <dt>{copy.statEvents}</dt>
              <dd>{data.totals.events}</dd>
            </div>
            <div className="home-stat">
              <dt>{copy.statGroups}</dt>
              <dd>{data.totals.groups}</dd>
            </div>
            <div className="home-stat">
              <dt>{copy.statOrganizations}</dt>
              <dd>{data.totals.organizations}</dd>
            </div>
            <div className="home-stat">
              <dt>{copy.statProfiles}</dt>
              <dd>{data.totals.profiles}</dd>
            </div>
          </dl>
        </header>
        <PublicWeekly locale={locale} />

        <PublicNewsSection items={news} locale={locale} />
        {data.cities.length ? (
          <section className="home-section">
            <h2 className="home-section__title">{copy.cities}</h2>
            <ul className="home-cities">
              {data.cities.map((city) => (
                <li key={city.provinceSlug}>
                  <Link className="home-city" href={buildProvincePath(locale, city.provinceSlug)}>
                    <IconCalendar size={13} />
                    <span>{city.provinceName}</span>
                    <span className="home-city__count">{city.total}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Section title={copy.events} items={data.events} kind="events" locale={locale} />
        <Section
          title={copy.organizations}
          items={data.organizations}
          kind="organizations"
          locale={locale}
        />
        <Section title={copy.groups} items={data.groups} kind="groups" locale={locale} />
        <Section title={copy.campaigns} items={data.campaigns} kind="campaigns" locale={locale} />

        {!data.events.length &&
        !data.groups.length &&
        !data.organizations.length &&
        !data.campaigns.length ? (
          <p className="home-empty">
            <IconGroups size={16} />
            <span>{copy.empty}</span>
          </p>
        ) : null}
      </div>
    </GuestActionProvider>
  );
}
