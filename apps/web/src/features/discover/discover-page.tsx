'use client';

import type { CityDiscoverCategory, CityDiscoverResponse } from '@sosyospark/contracts';
import { useEffect, useState, type ReactNode } from 'react';
import { ErrorBlock, PageContainer, RetryButton } from '../../components/ui';
import { CampaignCard } from '../campaigns/campaigns-pages';
import type { Locale, Messages } from '../locale';
import {
  DiscoverBusinessCard,
  DiscoverEventCard,
  DiscoverGroupCard,
  DiscoverPersonCard,
} from './discover-cards';
import { useContinuation } from '../use-continuation';
import { fetchCityDiscover } from './discover-api';

const categories: CityDiscoverCategory[] = [
  'all',
  'people',
  'events',
  'groups',
  'businesses',
  'campaigns',
];

const PREVIEW = {
  people: 6,
  events: 3,
  groups: 3,
  businesses: 3,
  campaigns: 3,
} as const;

export function DiscoverPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = messages.explore;
  const [category, setCategory] = useState<CityDiscoverCategory>('all');
  const [data, setData] = useState<CityDiscoverResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const paging = useContinuation(locale);
  const [when, setWhen] = useState('');
  async function load(next = category, cursor?: string) {
    const request = paging.start(cursor);
    if (!cursor) setData(null);
    setError(null);
    try {
      const result = await fetchCityDiscover(next, 12, {
        ...(cursor ? { cursor } : {}),
        ...(next === 'events' && when ? { when } : {}),
      });
      if (!request.active()) return;
      setData((prev) =>
        prev && cursor && next !== 'all'
          ? { ...result, [next]: [...prev[next], ...result[next]] }
          : result,
      );
      request.done(result.nextCursor);
    } catch {
      if (!request.active()) return;
      request.fail();
      if (!cursor) setError(t.error);
    }
  }

  useEffect(() => {
    void load(category);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, when]);

  const preview = category === 'all';
  const city = data ? { districtName: data.districtName, provinceName: data.provinceName } : null;
  const campaignSlugs = new Set((data?.campaigns ?? []).map((item) => item.organizationSlug));

  const people = preview ? (data?.people ?? []).slice(0, PREVIEW.people) : (data?.people ?? []);
  const events = preview ? (data?.events ?? []).slice(0, PREVIEW.events) : (data?.events ?? []);
  const groups = preview ? (data?.groups ?? []).slice(0, PREVIEW.groups) : (data?.groups ?? []);
  const businesses = preview
    ? (data?.businesses ?? []).slice(0, PREVIEW.businesses)
    : (data?.businesses ?? []);
  const campaigns = preview
    ? (data?.campaigns ?? []).slice(0, PREVIEW.campaigns)
    : (data?.campaigns ?? []);

  const showPeople = category === 'all' || category === 'people';
  const showEvents = category === 'all' || category === 'events';
  const showGroups = category === 'all' || category === 'groups';
  const showBusinesses = category === 'all' || category === 'businesses';
  const showCampaigns = category === 'all' || category === 'campaigns';

  return (
    <PageContainer className="discover-page">
      <header className="discover-head">
        <h1 className="discover-head__title">{t.title}</h1>
        <p className="discover-head__lead">{t.lead}</p>
        {city ? (
          <p className="discover-head__place">
            {city.provinceName} / {city.districtName}
          </p>
        ) : null}
      </header>
      {showEvents ? (
        <div className="discover-nav">
          {Object.entries({
            '': 'Hepsi',
            today: 'Bugün',
            weekend: 'Hafta sonu',
            available: 'Yer var',
            active: 'Şu anda devam edenler',
          }).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="discover-nav__item"
              aria-pressed={category === 'events' && when === key}
              onClick={() => {
                setCategory('events');
                setWhen(key);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="discover-nav" role="tablist" aria-label={t.title}>
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            className={`discover-nav__item${category === item ? ' is-active' : ''}`}
            aria-selected={category === item}
            onClick={() => setCategory(item)}
          >
            {t[item]}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : null}

      {data === null && !error ? <DiscoverSkeleton /> : null}

      {data ? (
        <div className="discover-feed">
          {showPeople ? (
            <DiscoverSection
              title={t.nearbyPeople}
              viewAllLabel={preview ? t.viewAll : null}
              onViewAll={() => setCategory('people')}
            >
              {people.length === 0 ? (
                <p className="discover-empty">{t.emptyPeople}</p>
              ) : (
                <div
                  className={`discover-people ${preview ? 'discover-people--row' : 'discover-people--grid'}`}
                >
                  {people.map((person) => (
                    <DiscoverPersonCard
                      key={person.username}
                      person={person}
                      locale={locale}
                      messages={messages}
                      onChanged={() => void load()}
                    />
                  ))}
                </div>
              )}
            </DiscoverSection>
          ) : null}

          {showEvents ? (
            <DiscoverSection
              title={t.upcomingEvents}
              viewAllLabel={preview ? t.viewAll : null}
              onViewAll={() => setCategory('events')}
            >
              {events.length === 0 ? (
                <p className="discover-empty">{t.emptyEvents}</p>
              ) : (
                <div className="discover-events">
                  {events.map((event) => (
                    <DiscoverEventCard
                      key={event.publicId}
                      event={event}
                      locale={locale}
                      messages={messages}
                      onChanged={() => void load()}
                    />
                  ))}
                </div>
              )}
            </DiscoverSection>
          ) : null}

          {showGroups ? (
            <DiscoverSection
              title={t.nearbyGroups}
              viewAllLabel={preview ? t.viewAll : null}
              onViewAll={() => setCategory('groups')}
            >
              {groups.length === 0 ? (
                <p className="discover-empty">{t.emptyGroups}</p>
              ) : (
                <div className="discover-groups">
                  {groups.map((group) => (
                    <DiscoverGroupCard
                      key={group.publicId}
                      group={group}
                      locale={locale}
                      messages={messages}
                      onChanged={() => void load()}
                    />
                  ))}
                </div>
              )}
            </DiscoverSection>
          ) : null}

          {showBusinesses ? (
            <DiscoverSection
              title={t.nearbyBusinesses}
              viewAllLabel={preview ? t.viewAll : null}
              onViewAll={() => setCategory('businesses')}
            >
              {businesses.length === 0 ? (
                <p className="discover-empty">{t.emptyBusinesses}</p>
              ) : (
                <div className="discover-bizs">
                  {businesses.map((organization) => (
                    <DiscoverBusinessCard
                      key={organization.publicId}
                      organization={organization}
                      locale={locale}
                      messages={messages}
                      hasCampaign={campaignSlugs.has(organization.slug)}
                    />
                  ))}
                </div>
              )}
            </DiscoverSection>
          ) : null}

          {showCampaigns ? (
            <DiscoverSection
              title={t.nearbyCampaigns}
              viewAllLabel={preview ? t.viewAll : null}
              onViewAll={() => setCategory('campaigns')}
            >
              {campaigns.length === 0 ? (
                <p className="discover-empty">{t.emptyCampaigns}</p>
              ) : (
                <div className="discover-campaigns campaign-list">
                  {campaigns.map((campaign) => (
                    <CampaignCard key={campaign.publicId} campaign={campaign} locale={locale} />
                  ))}
                </div>
              )}
            </DiscoverSection>
          ) : null}
        </div>
      ) : null}
      {data ? paging.more((cursor) => load(category, cursor)) : null}
    </PageContainer>
  );
}

function DiscoverSection({
  title,
  viewAllLabel,
  onViewAll,
  children,
}: {
  title: string;
  viewAllLabel: string | null;
  onViewAll: () => void;
  children: ReactNode;
}) {
  return (
    <section className="discover-section">
      <header className="discover-section__head">
        <h2 className="discover-section__title">{title}</h2>
        {viewAllLabel ? (
          <button type="button" className="discover-section__more" onClick={onViewAll}>
            {viewAllLabel}
          </button>
        ) : null}
      </header>
      {children}
    </section>
  );
}

function DiscoverSkeleton() {
  return (
    <div className="discover-skel" aria-hidden="true">
      <div className="discover-skel__people">
        <span />
        <span />
        <span />
      </div>
      <div className="discover-skel__cards">
        <span />
        <span />
      </div>
    </div>
  );
}
