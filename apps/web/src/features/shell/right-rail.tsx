'use client';

import { NeighborhoodCard } from '../neighborhoods/preferences';
import neighborhoodStyles from '../neighborhoods/surface.module.css';
import { Skeleton } from '@sosyospark/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type {
  Event,
  Group,
  PremiumEntitlementSummary,
  SponsoredFeedItem,
} from '@sosyospark/contracts';
import { IconSparkle } from '../../components/icons';
import { formatDayChip } from '../../components/format';
import { UserAvatar } from '../../components/ui';
import { AdBanner, AdSlotPreview } from '../ads/ad-banner';
import { fetchRailAds } from '../ads/ads-placement-api';
import { fillRailAdSlots } from '../ads/ads-placement';
import { authPath, eventPath, groupPath } from '../auth/routes';
import { cachedRequest } from '../auth/client-request-cache';
import { fetchEvents } from '../events/events-api';
import { fetchGroups } from '../groups/groups-api';
import type { Locale, Messages } from '../locale';
import { RecommendationRail } from '../recommendations/recommendation-rail';

/**
 * Right rail shows only real, viewer-scoped data. When the API returns nothing
 * we say so instead of inventing trends.
 */
export function RightRail({
  messages,
  locale,
  premium,
  showNeighborhood = false,
}: {
  messages: Messages;
  locale: Locale;
  premium?: PremiumEntitlementSummary;
  showNeighborhood?: boolean;
}) {
  const [events, setEvents] = useState<Event[] | null>(null);
  const [activeEvents, setActiveEvents] = useState<Event[] | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [ads, setAds] = useState<SponsoredFeedItem[] | null>(null);
  const [interestRevision, setInterestRevision] = useState(0);

  useEffect(() => {
    const refresh = () => setInterestRevision((current) => current + 1);
    window.addEventListener('member-interests-updated', refresh);
    return () => window.removeEventListener('member-interests-updated', refresh);
  }, []);

  useEffect(() => {
    let active = true;
    void cachedRequest('rail:events:upcoming', 30_000, () =>
      fetchEvents({ limit: 3, timing: 'upcoming', recommended: true }),
    )
      .then((result) => {
        if (active) setEvents(result.events);
      })
      .catch(() => {
        if (active) setEvents([]);
      });
    void cachedRequest('rail:events:active', 30_000, () =>
      fetchEvents({ limit: 5, timing: 'active', recommended: true }),
    )
      .then((result) => {
        if (active) setActiveEvents(result.events.slice(0, 5));
      })
      .catch(() => {
        if (active) setActiveEvents([]);
      });
    void cachedRequest('rail:groups', 30_000, () => fetchGroups({ limit: 4, recommended: true }))
      .then((result) => {
        if (active) setGroups(result.groups);
      })
      .catch(() => {
        if (active) setGroups([]);
      });
    // Premium üyelerde reklamsız deneyim: sponsorlu yerleşimleri hiç yükleme.
    if (premium?.isPremium) {
      setAds([]);
    } else {
      void fetchRailAds()
        .then((result) => {
          if (active) setAds(result);
        })
        .catch(() => {
          if (active) setAds([]);
        });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interestRevision]);

  return (
    <div className="app-rail__inner">
      <RecommendationRail locale={locale} surface="rail" />
      {showNeighborhood && <NeighborhoodCard locale={locale} />}
      <RailEventsCard
        id="rail-events"
        title={messages.upcomingEventsTitle}
        empty={messages.shell.upcomingEventsEmpty}
        events={events}
        locale={locale}
        moreHref={authPath(locale, 'events')}
        moreLabel={messages.shell.viewAll}
      />
      <RailEventsCard
        id="rail-active-events"
        title={messages.activeEventsTitle}
        empty={messages.shell.activeEventsEmpty}
        events={activeEvents}
        locale={locale}
        moreHref={`${authPath(locale, 'events')}?timing=active`}
        moreLabel={messages.shell.viewAll}
      />

      <section className="rail-card" aria-labelledby="rail-groups">
        <div className="rail-card__head">
          <h2 id="rail-groups">{messages.suggestedGroupsTitle}</h2>
          <Link className="rail-card__more" href={authPath(locale, 'groups')}>
            {messages.shell.viewAll}
          </Link>
        </div>
        {groups === null ? (
          <div className="rail-skeletons" aria-hidden="true">
            <Skeleton height="2.5rem" radius="0.5rem" />
            <Skeleton height="2.5rem" radius="0.5rem" />
            <Skeleton height="2.5rem" radius="0.5rem" />
          </div>
        ) : groups.length === 0 ? (
          <p className="rail-card__empty">{messages.shell.suggestedGroupsEmpty}</p>
        ) : (
          <ul className="rail-list">
            {groups.map((group) => (
              <li key={group.publicId}>
                <Link className="rail-row" href={groupPath(locale, group.slug)}>
                  <UserAvatar name={group.name} src={group.avatarUrl} size="md" />
                  <span className="rail-row__body">
                    <span className="rail-row__title ss-truncate">{group.name}</span>
                    <span className="rail-row__meta">
                      {group.memberCount} {messages.shell.memberCount}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {ads === null
        ? null
        : fillRailAdSlots(ads).map((slot) =>
            slot.kind === 'ad' ? (
              <AdBanner key={slot.ad.publicId} item={slot.ad} messages={messages} locale={locale} />
            ) : (
              <AdSlotPreview
                key={`preview-${slot.slot}`}
                slot={slot.slot}
                messages={messages}
                locale={locale}
              />
            ),
          )}

      {premium && !premium.isPremium ? (
        <section className="rail-card rail-promo">
          <span className="rail-promo__icon">
            <IconSparkle size={20} />
          </span>
          <h2>{messages.desktopNav.premium}</h2>
          <p>{messages.premiumRail.body}</p>
          <Link
            className="ss-button ss-button--primary ss-button--sm ss-btn-block"
            href={authPath(locale, 'premium')}
          >
            {messages.premiumRail.cta}
          </Link>
        </section>
      ) : null}
    </div>
  );
}

function RailEventsCard({
  id,
  title,
  empty,
  events,
  locale,
  moreHref,
  moreLabel,
}: {
  id: string;
  title: string;
  empty: string;
  events: Event[] | null;
  locale: Locale;
  moreHref: string;
  moreLabel: string;
}) {
  return (
    <section className="rail-card" aria-labelledby={id}>
      <div className="rail-card__head">
        <h2 id={id}>{title}</h2>
        <Link className="rail-card__more" href={moreHref}>
          {moreLabel}
        </Link>
      </div>
      {events === null ? (
        <div className="rail-skeletons" aria-hidden="true">
          <Skeleton height="2.75rem" radius="0.5rem" />
          <Skeleton height="2.75rem" radius="0.5rem" />
        </div>
      ) : events.length === 0 ? (
        <p className="rail-card__empty">{empty}</p>
      ) : (
        <ul className="rail-list">
          {events.map((event) => {
            const chip = formatDayChip(event.startsAt, locale);
            return (
              <li key={event.publicId}>
                <Link className="rail-row" href={eventPath(locale, event.slug)}>
                  <span className="rail-row__thumb rail-row__thumb--date">
                    <strong>{chip.day}</strong>
                    <span>{chip.month}</span>
                  </span>
                  <span className="rail-row__body">
                    <span className="rail-row__title ss-truncate">{event.title}</span>
                    <span className="rail-row__meta ss-truncate">{event.venueName}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function MobileNeighborhoodCards({
  locale,
  messages,
}: {
  locale: Locale;
  messages: Messages;
}) {
  const [mobile, setMobile] = useState(false),
    [items, setItems] = useState<Event[] | null>(null);
  useEffect(() => {
    if (!window.matchMedia) return;
    const m = window.matchMedia('(max-width:1199px)');
    const update = () => setMobile(m.matches);
    update();
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    let live = true;
    void cachedRequest('rail:events:upcoming', 30000, () =>
      fetchEvents({ limit: 3, timing: 'upcoming', recommended: true }),
    )
      .then((r) => {
        if (live) setItems(r.events.slice(0, 3));
      })
      .catch(() => {
        if (live) setItems([]);
      });
    return () => {
      live = false;
    };
  }, [mobile]);
  if (!mobile) return null;
  return (
    <div className={neighborhoodStyles.mobileOnly}>
      <NeighborhoodCard locale={locale} />
      <RailEventsCard
        id="mobile-upcoming-events"
        title={messages.upcomingEventsTitle}
        empty={messages.shell.upcomingEventsEmpty}
        events={items}
        locale={locale}
        moreHref={authPath(locale, 'events')}
        moreLabel={messages.shell.viewAll}
      />
    </div>
  );
}
