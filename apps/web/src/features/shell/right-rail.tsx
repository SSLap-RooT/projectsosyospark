'use client';

import { Skeleton } from '@sosyospark/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type {
  Event,
  Group,
  PremiumEntitlementSummary,
  SponsoredFeedItem,
} from '@sosyospark/contracts';
import { IconGroups, IconSparkle } from '../../components/icons';
import { formatDayChip } from '../../components/format';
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
}: {
  messages: Messages;
  locale: Locale;
  premium?: PremiumEntitlementSummary;
}) {
  const [events, setEvents] = useState<Event[] | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [ads, setAds] = useState<SponsoredFeedItem[] | null>(null);

  useEffect(() => {
    let active = true;
    void cachedRequest('rail:events', 30_000, () => fetchEvents({ limit: 3 }))
      .then((result) => {
        if (active) setEvents(result.events);
      })
      .catch(() => {
        if (active) setEvents([]);
      });
    void cachedRequest('rail:groups', 30_000, () => fetchGroups({ limit: 4 }))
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
  }, []);

  return (
    <div className="app-rail__inner">
      <RecommendationRail locale={locale} surface="rail" />
      <section className="rail-card" aria-labelledby="rail-events">
        <div className="rail-card__head">
          <h2 id="rail-events">{messages.upcomingEventsTitle}</h2>
          <Link className="rail-card__more" href={authPath(locale, 'events')}>
            {messages.shell.viewAll}
          </Link>
        </div>
        {events === null ? (
          <div className="rail-skeletons" aria-hidden="true">
            <Skeleton height="2.75rem" radius="0.5rem" />
            <Skeleton height="2.75rem" radius="0.5rem" />
          </div>
        ) : events.length === 0 ? (
          <p className="rail-card__empty">{messages.shell.upcomingEventsEmpty}</p>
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
                  <span className="rail-row__thumb rail-row__thumb--circle">
                    <IconGroups size={20} />
                  </span>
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
