import type { Event, Group, PublicOrganizationProfile } from '@sosyospark/contracts';
import type { BusinessAuction } from '@sosyospark/contracts/auctions';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  auctionPath,
  authPath,
  eventPath,
  groupPath,
  organizationPath,
} from '../features/auth/routes';
import type { Locale, Messages } from '../features/locale';
import { fillSocialLabel } from '../features/social/social-context';
import { DEFAULT_EVENT_COVER } from '../features/events/events-api';
import { formatCount, formatDateTime, formatDayChip, formatMoney } from './format';
import { IconBuilding, IconCalendar, IconGavel, IconGroups, IconMapPin, IconUsers } from './icons';
import { StatusBadge } from './status-badge';
import { StatusTag, UserAvatar } from './ui';

function humanizeNameKey(value: string): string {
  if (!value.includes('.')) return value;
  return (value.split('.').pop() ?? value)
    .replace(/[-_]+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());
}

function Card({
  cover,
  children,
  offset = false,
  status,
  coverClassName,
}: {
  cover?: ReactNode;
  children: ReactNode;
  offset?: boolean;
  status?: ReactNode;
  coverClassName?: string;
}) {
  return (
    <article className="ec">
      <div className={`ec__cover${coverClassName ? ` ${coverClassName}` : ''}`}>
        {cover}
        {status ? <div className="ec__cover-tags">{status}</div> : null}
      </div>
      <div className={`ec__body${offset ? ' ec__body--offset' : ''}`}>{children}</div>
    </article>
  );
}

export function GroupCard({
  group,
  locale,
  messages,
  labels,
  actions,
  extra,
}: {
  group: Group;
  locale: Locale;
  messages: Messages;
  labels: { category: string; members: string; scope: string; detail: string };
  actions?: ReactNode;
  extra?: ReactNode;
}) {
  const href = groupPath(locale, group.slug);
  return (
    <Card
      offset
      coverClassName="ec__cover--photo"
      cover={
        <>
          {group.coverUrl ? (
            <img src={group.coverUrl} alt="" />
          ) : (
            <span className="ec__cover-fill" aria-hidden="true" />
          )}
          <div className="ec__avatar ec__avatar--round">
            <UserAvatar name={group.name} src={group.avatarUrl} size="lg" />
          </div>
        </>
      }
      status={
        group.status !== 'active' ? <StatusBadge status={group.status} messages={messages} /> : null
      }
    >
      <div className="ec__content">
        <span className="ec__eyebrow">
          <IconGroups size={14} />
          {humanizeNameKey(labels.category)}
        </span>
        <h3 className="ec__title">
          <Link href={href}>{group.name}</Link>
        </h3>
        <p className="ec__text ss-clamp-2">{group.description}</p>
        <div className="ec__facts">
          <span className="ec__fact">
            <IconUsers size={14} />
            <strong>{formatCount(group.memberCount, locale)}</strong> {labels.members}
          </span>
          {group.friendsInGroupCount > 0 ? (
            <span className="ec__fact">
              <IconUsers size={14} />
              {fillSocialLabel(messages.social.friendsInGroup, group.friendsInGroupCount)}
            </span>
          ) : null}
          <span className="ec__fact">
            <IconMapPin size={14} />
            {labels.scope}
          </span>
        </div>
      </div>
      <div className="ec__foot">
        <div className="ss-btn-row">
          {actions ?? (
            <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
              {labels.detail}
            </Link>
          )}
          {extra}
        </div>
      </div>
    </Card>
  );
}

export function EventCard({
  event,
  locale,
  messages,
  labels,
  actions,
  extra,
}: {
  event: Event;
  locale: Locale;
  messages: Messages;
  labels: {
    category: string;
    detail: string;
    remaining: string;
    instantActive?: string;
    instantEnded?: string;
    instantMinutesLeft?: string;
  };
  actions?: ReactNode;
  extra?: ReactNode;
}) {
  const href = eventPath(locale, event.slug);
  const chip = formatDayChip(event.startsAt, locale);
  const instantEnded =
    event.eventType === 'instant' && new Date(event.endsAt).getTime() <= Date.now();
  const instantActive =
    event.eventType === 'instant' && event.status === 'published' && !instantEnded;
  const instantMinutesLeft = Math.max(
    1,
    Math.ceil((new Date(event.endsAt).getTime() - Date.now()) / 60_000),
  );
  const instantLabels = {
    tr: { active: 'Şimdi aktif', ended: 'Buluşma sona erdi', minutes: '{n} dk kaldı' },
    en: { active: 'Active now', ended: 'Meetup ended', minutes: '{n} min left' },
    de: { active: 'Jetzt aktiv', ended: 'Treffen beendet', minutes: 'Noch {n} Min.' },
  }[locale];
  return (
    <Card
      offset
      coverClassName="ec__cover--photo ec__cover--event"
      cover={
        <>
          <img
            src={event.coverUrl || DEFAULT_EVENT_COVER}
            alt=""
            loading="lazy"
            className="ec__img"
          />
          <div className="ec__date">
            <strong>{chip.day}</strong>
            <span>{chip.month}</span>
          </div>
        </>
      }
      status={
        <>
          {event.status !== 'published' ? (
            <StatusBadge status={event.status} messages={messages} />
          ) : null}
          {event.viewerAttendance?.level === 'verified' ? (
            <StatusTag tone="brand" plain>
              {messages.calendar.verified}
            </StatusTag>
          ) : event.viewerAttendance?.level === 'self_present' ? (
            <StatusTag plain>
              {new Date(event.endsAt).getTime() < Date.now()
                ? messages.calendar.attended
                : messages.calendar.here}
            </StatusTag>
          ) : event.joinCta === 'joined' || event.viewerParticipation?.status === 'confirmed' ? (
            <StatusTag plain>{messages.calendar.going}</StatusTag>
          ) : event.viewerParticipation ? (
            <StatusBadge status={event.viewerParticipation.status} messages={messages} />
          ) : null}
        </>
      }
    >
      <div className="ec__content">
        <span className="ec__eyebrow">
          <IconCalendar size={14} />
          {humanizeNameKey(labels.category)}
        </span>
        <h3 className="ec__title">
          <Link href={href}>{event.title}</Link>
        </h3>
        <div className="ec__facts">
          <span className="ec__fact" suppressHydrationWarning>
            <IconCalendar size={14} />
            {instantEnded
              ? (labels.instantEnded ?? instantLabels.ended)
              : instantActive
                ? `${labels.instantActive ?? instantLabels.active} · ${(labels.instantMinutesLeft ?? instantLabels.minutes).replace('{n}', String(instantMinutesLeft))}`
                : formatDateTime(event.startsAt, locale)}
          </span>
          <span className="ec__fact">
            <IconMapPin size={14} />
            {event.venueName}
          </span>
          <span className="ec__fact">
            <IconUsers size={14} />
            <strong>{event.confirmedCount}</strong> / {event.capacity} · {event.remainingCapacity}{' '}
            {labels.remaining}
          </span>
          {event.friendsAttendingCount > 0 ? (
            <span className="ec__fact">
              <IconUsers size={14} />
              {fillSocialLabel(messages.social.friendsAttending, event.friendsAttendingCount)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="ec__foot">
        <span className="ec__fact">{event.organizer.displayName}</span>
        <div className="ss-btn-row">
          {actions ?? (
            <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
              {labels.detail}
            </Link>
          )}
          {event.viewerParticipation &&
          (event.viewerParticipation.status === 'confirmed' ||
            event.viewerParticipation.status === 'checked_in') ? (
            <Link
              className="ss-button ss-button--ghost ss-button--sm"
              href={authPath(locale, 'calendar')}
            >
              {messages.calendar.open}
            </Link>
          ) : null}
          {extra}
        </div>
      </div>
    </Card>
  );
}

export function OrganizationCard({
  organization,
  locale,
  labels,
  actions,
  extra,
}: {
  organization: PublicOrganizationProfile;
  locale: Locale;
  labels: { type: string; followers: string; detail: string };
  actions?: ReactNode;
  extra?: ReactNode;
}) {
  const href = organizationPath(locale, organization.slug);
  return (
    <Card
      offset
      coverClassName="ec__cover--photo"
      cover={
        <>
          {organization.coverUrl ? (
            <img src={organization.coverUrl} alt="" />
          ) : (
            <span className="ec__cover-fill" aria-hidden="true" />
          )}
          <div className="ec__avatar">
            <UserAvatar name={organization.displayName} src={organization.logoUrl} size="lg" />
          </div>
        </>
      }
    >
      <div className="ec__content">
        <span className="ec__eyebrow">
          <IconBuilding size={14} />
          {labels.type}
        </span>
        <h3 className="ec__title">
          <Link href={href}>{organization.displayName}</Link>
        </h3>
        {organization.description ? (
          <p className="ec__text ss-clamp-2">{organization.description}</p>
        ) : null}
        <div className="ec__facts">
          <span className="ec__fact">
            <IconMapPin size={14} />
            {organization.district.name} · {organization.province.name}
          </span>
          <span className="ec__fact">
            <IconUsers size={14} />
            <strong>{formatCount(organization.followerCount, locale)}</strong> {labels.followers}
          </span>
        </div>
      </div>
      <div className="ec__foot">
        <div className="ss-btn-row">
          {actions ?? (
            <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
              {labels.detail}
            </Link>
          )}
          {extra}
        </div>
      </div>
    </Card>
  );
}

export function AuctionCard({
  auction,
  locale,
  messages,
  labels,
  actions,
  href: hrefOverride,
}: {
  auction: BusinessAuction;
  locale: Locale;
  messages: Messages;
  labels: { eyebrow: string; closesAt: string; capacity: string; myBid: string; detail: string };
  actions?: ReactNode;
  href?: string;
}) {
  const href = hrefOverride ?? auctionPath(locale, auction.publicId);
  return (
    <Card status={<StatusBadge status={auction.status} messages={messages} />}>
      <div className="ec__content">
        <span className="ec__eyebrow">
          <IconGavel size={14} />
          {labels.eyebrow}
        </span>
        <h3 className="ec__title">
          <Link href={href}>{auction.eventTitle}</Link>
        </h3>
        <div className="ec__facts">
          <span className="ec__fact" suppressHydrationWarning>
            <IconCalendar size={14} />
            {labels.closesAt}: {formatDateTime(auction.closesAt, locale)}
          </span>
          <span className="ec__fact">
            <IconUsers size={14} />
            {labels.capacity}: <strong>{auction.minimumCapacity}</strong>
          </span>
        </div>
      </div>
      <div className="ec__foot">
        {auction.myBid ? (
          <span className="ec__fact">
            {labels.myBid}:{' '}
            <strong className="ss-money">{formatMoney(auction.myBid.amountKurus, locale)}</strong>
          </span>
        ) : (
          <span />
        )}
        <div className="ss-btn-row">
          {actions ?? (
            <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
              {labels.detail}
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
