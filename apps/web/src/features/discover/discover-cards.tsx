'use client';

import type {
  DiscoveredPerson,
  Event,
  EventJoinCta,
  Group,
  PublicOrganizationProfile,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { formatCount, formatDayChip, formatTime } from '../../components/format';
import { IconGroups, IconMapPin, IconUserPlus, IconUsers } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { eventPath, groupPath, organizationPath, publicUserPath } from '../auth/routes';
import { DEFAULT_EVENT_COVER, joinEvent } from '../events/events-api';
import { eventCategoryDisplay } from '../events/events-pages';
import { joinGroup } from '../groups/groups-api';
import type { Locale, Messages } from '../locale';
import { StartDmButton } from '../messages/start-dm-button';
import { businessFacilitiesCopy } from '../organizations/business-facilities';
import { sendFriendRequest } from '../social/social-api';
import { fillSocialLabel, socialContextLines } from '../social/social-context';
import { SocialCompatibilitySummary } from '../social/user-row';

const amenityCopy: Record<string, Record<Locale, string>> = {
  wheelchair_access: { tr: 'Engelli erişimi', en: 'Wheelchair access', de: 'Barrierefreiheit' },
  parking: { tr: 'Otopark', en: 'Parking', de: 'Parkplatz' },
  wifi: { tr: 'Wi-Fi', en: 'Wi-Fi', de: 'WLAN' },
  outdoor_seating: { tr: 'Açık alan', en: 'Outdoor seating', de: 'Außenbereich' },
  takeaway: { tr: 'Paket servis', en: 'Takeaway', de: 'Zum Mitnehmen' },
  kids_area: { tr: 'Çocuk alanı', en: 'Kids area', de: 'Kinderbereich' },
  reservation: { tr: 'Rezervasyon', en: 'Reservations', de: 'Reservierung' },
  live_music: { tr: 'Canlı müzik', en: 'Live music', de: 'Live-Musik' },
  pet_friendly: { tr: 'Evcil hayvan dostu', en: 'Pet friendly', de: 'Haustierfreundlich' },
};

function humanizeNameKey(value: string): string {
  if (!value.includes('.')) return value;
  return (value.split('.').pop() ?? value)
    .replace(/[-_]+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());
}

function locationLine(location: { districtName: string; provinceName: string } | null | undefined) {
  if (!location) return null;
  return `${location.districtName} · ${location.provinceName}`;
}

function joinEventLabel(t: Messages['explore'], cta: EventJoinCta) {
  if (cta === 'join_waitlist') return t.joinWaitlist;
  if (cta === 'joined') return t.joinedEvent;
  return t.joinEvent;
}

function groupCategoryLabel(group: Group, messages: Messages) {
  return messages.groups.categoryLabels[group.category.slug] ?? group.category.nameKey;
}

function groupScopeLabel(group: Group, messages: Messages) {
  return group.scope === 'province' ? messages.groups.scopeProvince : messages.groups.scopeDistrict;
}

function businessChips(organization: PublicOrganizationProfile, locale: Locale): string[] {
  const chips: string[] = [];
  for (const amenity of organization.amenities) {
    const label = amenityCopy[amenity.slug]?.[locale];
    if (label) chips.push(label);
  }
  const facilities = organization.facilities;
  if (facilities?.declared) {
    const copy = businessFacilitiesCopy[locale];
    if (facilities.hasInternet) chips.push(copy.fields.hasInternet.publicLabel);
    if (facilities.hasKidsArea) chips.push(copy.fields.hasKidsArea.publicLabel);
    if (facilities.hasAirConditioning) chips.push(copy.fields.hasAirConditioning.publicLabel);
    if (facilities.hasMusic) chips.push(copy.fields.hasMusic.publicLabel);
  }
  return [...new Set(chips)].slice(0, 3);
}

export function DiscoverPersonCard({
  person,
  locale,
  messages,
  onChanged,
}: {
  person: DiscoveredPerson;
  locale: Locale;
  messages: Messages;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const href = publicUserPath(locale, person.username);
  const context = socialContextLines(person.socialContext, messages.social)[0];
  const place = locationLine(person.location);
  const status = person.friendshipStatus ?? 'none';

  async function addFriend() {
    if (busy) return;
    setBusy(true);
    try {
      await sendFriendRequest(person.username);
      onChanged();
    } catch {
      setBusy(false);
    }
  }

  return (
    <article className="discover-person">
      <div className="discover-person__top">
        <UserAvatar name={person.displayName} src={person.avatar.avatarUrl} size="md" href={href} />
        <div className="discover-person__identity">
          <Link className="discover-person__name" href={href}>
            {person.displayName}
          </Link>
          <span className="discover-person__handle">@{person.username}</span>
          {place ? (
            <span className="discover-person__place">
              <IconMapPin size={12} />
              <span>{place}</span>
            </span>
          ) : null}
          {context ? <span className="discover-person__context">{context}</span> : null}
        </div>
      </div>
      {person.compatibility ? (
        <SocialCompatibilitySummary compatibility={person.compatibility} locale={locale} />
      ) : null}
      <div className="discover-person__action">
        {status === 'none' ? (
          <button
            type="button"
            className="ss-button ss-button--primary ss-button--sm"
            disabled={busy}
            onClick={() => void addFriend()}
          >
            <IconUserPlus size={15} />
            {messages.explore.addFriend}
          </button>
        ) : status === 'friends' ? (
          <StartDmButton
            locale={locale}
            username={person.username}
            label={messages.social.sendMessage}
          />
        ) : status === 'outgoing_request' || status === 'incoming_request' ? (
          <span className="discover-person__pending">{messages.social.pendingLabel}</span>
        ) : null}
      </div>
    </article>
  );
}

export function DiscoverEventCard({
  event,
  locale,
  messages,
  onChanged,
}: {
  event: Event;
  locale: Locale;
  messages: Messages;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const href = eventPath(locale, event.slug);
  const chip = formatDayChip(event.startsAt, locale);
  const clickable = event.joinCta === 'join' || event.joinCta === 'join_waitlist';
  const place = event.venueName || event.districtName || event.provinceName;

  async function join() {
    if (!clickable || busy) return;
    setBusy(true);
    try {
      await joinEvent(event.slug);
      onChanged();
    } catch {
      setBusy(false);
    }
  }

  return (
    <article className="discover-event">
      <Link className="discover-event__cover" href={href}>
        <img
          src={event.coverUrl || DEFAULT_EVENT_COVER}
          alt=""
          loading="lazy"
          className="discover-event__img"
        />
        <div className="discover-event__badge">
          <strong className="discover-event__badge-day">{chip.day}</strong>
          <span className="discover-event__badge-month">{chip.month}</span>
        </div>
        <span className="discover-event__kicker">
          {eventCategoryDisplay(locale, event.category.slug, event.category.nameKey)}
        </span>
      </Link>
      <div className="discover-event__body">
        <h3 className="discover-event__title">
          <Link href={href}>{event.title}</Link>
        </h3>
        <div className="discover-event__meta">
          <span suppressHydrationWarning>{formatTime(event.startsAt, locale)}</span>
          {place ? <span>{place}</span> : null}
        </div>
        <p className="discover-event__organizer">{event.organizer.displayName}</p>
        {event.friendsAttendingCount > 0 ? (
          <p className="discover-event__social">
            <IconUsers size={13} />
            <span>
              {fillSocialLabel(messages.social.friendsAttending, event.friendsAttendingCount)}
            </span>
          </p>
        ) : null}
        <div className="discover-event__actions">
          <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
            {messages.explore.viewEvent}
          </Link>
          {event.joinCta === 'unavailable' && !event.viewerCanJoin ? null : (
            <button
              type="button"
              className={`ss-button ss-button--sm ${clickable ? 'ss-button--primary' : 'ss-button--ghost'}`}
              disabled={!clickable || busy}
              onClick={() => void join()}
            >
              {joinEventLabel(messages.explore, event.joinCta)}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function DiscoverGroupCard({
  group,
  locale,
  messages,
  onChanged,
}: {
  group: Group;
  locale: Locale;
  messages: Messages;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const href = groupPath(locale, group.slug);
  const isMember = group.viewerMembership?.status === 'active';
  const banned = group.viewerMembership?.status === 'banned';

  async function join() {
    if (busy || isMember || banned) return;
    setBusy(true);
    try {
      await joinGroup(group.slug);
      onChanged();
    } catch {
      setBusy(false);
    }
  }

  return (
    <article className="discover-group">
      <div className="discover-group__cover">
        <Link href={href} className="discover-group__cover-link" tabIndex={-1} aria-hidden="true">
          {group.coverUrl ? (
            <img src={group.coverUrl} alt="" className="discover-group__cover-img" />
          ) : (
            <span className="discover-group__cover-fill" aria-hidden="true" />
          )}
        </Link>
        <div className="discover-group__avatar">
          <UserAvatar name={group.name} src={group.avatarUrl} size="md" href={href} />
        </div>
      </div>
      <div className="discover-group__body">
        <div className="discover-group__eyebrow">
          <IconGroups size={13} />
          <span>{humanizeNameKey(groupCategoryLabel(group, messages))}</span>
        </div>
        <h3 className="discover-group__title">
          <Link href={href}>{group.name}</Link>
        </h3>
        {group.description ? <p className="discover-group__desc">{group.description}</p> : null}
        <div className="discover-group__facts">
          <span className="discover-group__fact">
            <IconUsers size={13} />
            <span>
              <strong>{formatCount(group.memberCount, locale)}</strong> {messages.groups.members}
            </span>
          </span>
          {group.friendsInGroupCount > 0 ? (
            <span className="discover-group__fact">
              <IconUsers size={13} />
              <span>
                {fillSocialLabel(messages.social.friendsInGroup, group.friendsInGroupCount)}
              </span>
            </span>
          ) : null}
          <span className="discover-group__fact">
            <IconMapPin size={13} />
            <span>{groupScopeLabel(group, messages)}</span>
          </span>
        </div>
        <div className="discover-group__actions">
          {!isMember && !banned ? (
            <button
              type="button"
              className="ss-button ss-button--primary ss-button--sm"
              disabled={busy}
              onClick={() => void join()}
            >
              {messages.groups.join}
            </button>
          ) : null}
          <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
            {messages.groups.detail}
          </Link>
        </div>
      </div>
    </article>
  );
}

export function DiscoverBusinessCard({
  organization,
  locale,
  messages,
  hasCampaign,
}: {
  organization: PublicOrganizationProfile;
  locale: Locale;
  messages: Messages;
  hasCampaign: boolean;
}) {
  const href = organizationPath(locale, organization.slug);
  const chips = businessChips(organization, locale);
  const place = `${organization.district.name} · ${organization.province.name}`;
  const category =
    organization.amenities[0] != null
      ? (amenityCopy[organization.amenities[0].slug]?.[locale] ?? messages.explore.businesses)
      : messages.explore.businesses;

  return (
    <article className="discover-biz">
      <div className="discover-biz__cover">
        <Link href={href} className="discover-biz__cover-link" tabIndex={-1} aria-hidden="true">
          {organization.coverUrl ? (
            <img src={organization.coverUrl} alt="" className="discover-biz__cover-img" />
          ) : (
            <span className="discover-biz__cover-fill" aria-hidden="true" />
          )}
        </Link>
        <div className="discover-biz__logo">
          <UserAvatar
            name={organization.displayName}
            src={organization.logoUrl}
            size="md"
            href={href}
          />
        </div>
      </div>
      <div className="discover-biz__body">
        <span className="discover-biz__kicker">{category}</span>
        <h3 className="discover-biz__title">
          <Link href={href}>{organization.displayName}</Link>
        </h3>
        <p className="discover-biz__place">
          <IconMapPin size={13} />
          <span>{place}</span>
        </p>
        {chips.length > 0 ? (
          <div className="discover-biz__chips">
            {chips.map((chip) => (
              <span key={chip} className="discover-biz__chip">
                {chip}
              </span>
            ))}
          </div>
        ) : null}
        {hasCampaign ? (
          <span className="discover-biz__campaign">{messages.explore.activeCampaign}</span>
        ) : null}
        <div className="discover-biz__action">
          <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
            {messages.explore.viewProfile}
          </Link>
        </div>
      </div>
    </article>
  );
}
