'use client';
import { useContinuation } from '../use-continuation';

import { notificationsResponseSchema, type Notification } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import {
  IconBell,
  IconCalendar,
  IconCheck,
  IconComment,
  IconGavel,
  IconGroups,
  IconHeart,
  IconShield,
  IconSparkle,
  IconUserPlus,
  IconWallet,
} from '../../components/icons';
import { formatDateTime, formatRelative } from '../../components/format';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  PageHeader,
  Panel,
  RetryButton,
  RowSkeleton,
  UserAvatar,
} from '../../components/ui';
import {
  authPath,
  ticketPath,
  campaignPath,
  eventPath,
  eventManagePath,
  groupManagePath,
  organizationManagePath,
  organizationCampaignsPath,
  organizationAdsPath,
  organizationPath,
  postPath,
  publicUserPath,
  systemMessagePath,
} from '../auth/routes';
import { markNotificationRead, markAllNotificationsRead } from './feed-api';
import type { Locale, Messages } from '../locale';

type Kind = 'default' | 'like' | 'comment' | 'money' | 'warn';

const kindByType: Record<string, Kind> = {
  post_liked: 'like',
  post_commented: 'comment',
  post_mentioned: 'comment',
  comment_mentioned: 'comment',
  eft_update: 'money',
  premium_update: 'money',
  auction_result: 'money',
  moderation_update: 'warn',
};

function iconFor(type: string) {
  switch (type) {
    case 'friend_request_received':
    case 'friend_request_accepted':
      return <IconUserPlus size={12} />;
    case 'post_liked':
      return <IconHeart size={12} />;
    case 'post_commented':
    case 'post_mentioned':
    case 'comment_mentioned':
      return <IconComment size={12} />;
    case 'group_membership':
      return <IconGroups size={12} />;
    case 'event_update':
    case 'event_reminder':
      return <IconCalendar size={12} />;
    case 'auction_result':
      return <IconGavel size={12} />;
    case 'eft_update':
      return <IconWallet size={12} />;
    case 'premium_update':
      return <IconSparkle size={12} />;
    case 'moderation_update':
      return <IconShield size={12} />;
    default:
      return <IconBell size={12} />;
  }
}

/**
 * Entity navigation only points at routes that really exist for this viewer, so
 * notifications never dead-end on an unresolvable id.
 */
function targetFor(item: Notification, locale: Locale, homeHref: string): string | null {
  if (typeof item.metadata.reviewDecision === 'string') {
    const target = item.metadata.targetPath;
    if (typeof target !== 'string') return null;
    // Only known local management destinations are accepted from notification metadata.
    const event = /^\/etkinlikler\/([a-zA-Z0-9_-]+)\/yonet$/.exec(target);
    if (event?.[1]) return eventManagePath(locale, event[1]);
    const group = /^\/gruplar\/([a-zA-Z0-9_-]+)\/yonet$/.exec(target);
    if (group?.[1]) return groupManagePath(locale, group[1]);
    const organization = /^\/kuruluslarim\/([a-fA-F0-9-]+)\/(yonet|kampanyalar|reklamlar)$/.exec(
      target,
    );
    if (organization?.[1]) {
      if (organization[2] === 'kampanyalar')
        return organizationCampaignsPath(locale, organization[1]);
      if (organization[2] === 'reklamlar') return organizationAdsPath(locale, organization[1]);
      return organizationManagePath(locale, organization[1]);
    }
    return null;
  }
  switch (item.type) {
    case 'organization_announcement':
      return typeof item.metadata.organizationSlug === 'string'
        ? `${organizationPath(locale, item.metadata.organizationSlug)}?tab=announcements#announcement-${item.entityPublicId ?? ''}`
        : null;
    case 'organization_campaign':
      return item.entityPublicId ? campaignPath(locale, item.entityPublicId) : null;
    case 'system_message':
      if (item.metadata.ctaPath === '/pasaport' && item.entityType === null) return '/pasaport';
      return item.entityType === 'system_message' && item.entityPublicId
        ? systemMessagePath(locale, item.entityPublicId)
        : null;
    case 'friend_request_received':
      return authPath(locale, 'friendRequests');
    case 'friend_request_accepted':
      return item.actor ? publicUserPath(locale, item.actor.username) : authPath(locale, 'friends');
    case 'post_liked':
    case 'post_commented':
    case 'post_mentioned':
      return item.entityType === 'post' && item.entityPublicId
        ? postPath(locale, item.entityPublicId)
        : homeHref;
    case 'comment_mentioned':
      // Comment entities have no standalone page; actor profile is the best safe target.
      return item.actor ? publicUserPath(locale, item.actor.username) : homeHref;
    case 'group_membership':
      return authPath(locale, 'myGroups');
    case 'event_update': {
      if (item.metadata.action === 'event.promoted' && typeof item.metadata.ticketId === 'string')
        return ticketPath(locale, item.metadata.ticketId);
      if (item.metadata.action === 'event.completed' && item.metadata.canPost === true) {
        return `${homeHref}#event-composer`;
      }
      const event = item.metadata.event;
      const slug =
        typeof event === 'object' && event !== null && 'slug' in event
          ? (event as { slug?: unknown }).slug
          : item.metadata.eventSlug;
      return typeof slug === 'string' && slug.length > 0
        ? eventPath(locale, slug)
        : authPath(locale, 'myEvents');
    }
    case 'event_reminder': {
      const slug = item.metadata.eventSlug;
      return typeof slug === 'string' && slug.length > 0
        ? eventPath(locale, slug)
        : authPath(locale, 'calendar');
    }
    case 'organization_approval':
      return authPath(locale, 'myOrganizations');
    case 'ad_approval':
      return authPath(locale, 'myOrganizations');
    case 'auction_result':
      return authPath(locale, 'myBids');
    case 'eft_update':
      return authPath(locale, 'wallet');
    case 'premium_update':
      return authPath(locale, 'premiumHistory');
    default:
      return null;
  }
}

export function NotificationItem({
  item,
  locale,
  messages,
  homeHref,
  onMarkRead,
  onNavigate,
}: {
  item: Notification;
  locale: Locale;
  messages: Messages;
  homeHref: string;
  onMarkRead: (publicId: string) => void | Promise<void>;
  onNavigate?: (item: Notification, href: string) => void;
}) {
  const clause = notificationClause(item, locale, messages);
  const context = eventNotificationContext(item, locale);
  const kind = kindByType[item.type] ?? 'default';
  const href = targetFor(item, locale, homeHref);
  const body: ReactNode = (
    <>
      <span className="notif__icon">
        {item.actor ? (
          <UserAvatar name={item.actor.displayName} src={item.actor.avatarKey} size="sm" />
        ) : (
          <UserAvatar name="S" size="sm" />
        )}
        <span className={`notif__kind notif__kind--${kind}`}>{iconFor(item.type)}</span>
      </span>
      <span className="notif__body">
        <span className="notif__text">
          {item.actor && !item.metadata.reviewDecision ? (
            <strong>{item.actor.displayName} </strong>
          ) : null}
          {clause}
        </span>
        {context ? <span className="notif__context">{context}</span> : null}
        <span className="notif__time" suppressHydrationWarning>
          {formatRelative(item.createdAt, locale)}
        </span>
      </span>
    </>
  );

  return (
    <li>
      <div className={`notif${item.readAt ? '' : ' is-unread'}`}>
        {href ? (
          <Link
            href={href}
            className="notif__link"
            onClick={(event) => {
              if (onNavigate) {
                event.preventDefault();
                onNavigate(item, href);
                return;
              }
              if (!item.readAt) void onMarkRead(item.publicId);
            }}
          >
            {body}
          </Link>
        ) : (
          <div className="notif__link">{body}</div>
        )}
        {!item.readAt ? (
          <span className="notif__aside">
            <button
              type="button"
              className="ss-ibtn"
              aria-label={messages.shell.markRead}
              title={messages.shell.markRead}
              onClick={() => void onMarkRead(item.publicId)}
            >
              <IconCheck size={18} />
            </button>
          </span>
        ) : null}
      </div>
    </li>
  );
}

function notificationClause(item: Notification, locale: Locale, messages: Messages): string {
  const decision = item.metadata.reviewDecision;
  if (typeof decision === 'string') {
    const title = typeof item.metadata.title === 'string' ? item.metadata.title : '';
    const decisions: Record<string, Record<Locale, string>> = {
      approved: { tr: 'Onaylandı', en: 'Approved', de: 'Genehmigt' },
      active: { tr: 'Onaylandı', en: 'Approved', de: 'Genehmigt' },
      published: {
        tr: 'Onaylandı ve yayınlandı',
        en: 'Approved and published',
        de: 'Genehmigt und veröffentlicht',
      },
      changes_requested: {
        tr: 'Düzeltme istendi',
        en: 'Changes requested',
        de: 'Korrektur angefordert',
      },
      rejected: { tr: 'Reddedildi', en: 'Rejected', de: 'Abgelehnt' },
      cancelled: { tr: 'İptal edildi', en: 'Cancelled', de: 'Abgesagt' },
      suspended: { tr: 'Askıya alındı', en: 'Suspended', de: 'Gesperrt' },
    };
    return `${title ? `${title}: ` : ''}${decisions[decision]?.[locale] ?? messages.notificationCenter.types[item.type] ?? ''}`;
  }
  if (item.type === 'organization_announcement' || item.type === 'organization_campaign') {
    const name =
      typeof item.metadata.organizationName === 'string' ? item.metadata.organizationName : '';
    const title = typeof item.metadata.title === 'string' ? item.metadata.title : '';
    const campaign = item.type === 'organization_campaign';
    const action =
      locale === 'en'
        ? campaign
          ? 'published a campaign'
          : 'published an announcement'
        : locale === 'de'
          ? campaign
            ? 'hat eine Kampagne veröffentlicht'
            : 'hat eine Mitteilung veröffentlicht'
          : campaign
            ? 'yeni bir kampanya yayınladı'
            : 'yeni bir duyuru yayınladı';
    return `${name} ${action}${title ? `: ${title}` : '.'}`;
  }
  if (item.type === 'system_message') {
    const subject = item.metadata.subject;
    const body = item.metadata.body;
    if (typeof subject === 'string' && typeof body === 'string') {
      const preview = body.replace(/\s+/g, ' ').trim().slice(0, 140);
      return `${subject} — ${preview}`;
    }
  }
  if (item.type !== 'event_update') {
    return messages.notificationCenter.types[item.type] ?? item.messageKey;
  }
  const action = item.metadata.action;
  if (action === 'event.followed')
    return 'Takip ettiğin yeni plan · ' + String(item.metadata.eventTitle ?? '');
  if (action === 'event.promoted')
    return [
      locale === 'tr'
        ? 'Sıran geldi, yerin ayrıldı'
        : locale === 'de'
          ? 'Dein Platz ist frei'
          : 'Your spot is confirmed',
      item.metadata.eventTitle,
      typeof item.metadata.startsAt === 'string'
        ? new Date(item.metadata.startsAt).toLocaleString(locale, { timeZone: 'Europe/Istanbul' })
        : '',
      item.metadata.venue,
    ]
      .filter((v) => typeof v === 'string' && v)
      .join(' · ');
  if (action === 'event.cancelled') {
    return locale === 'tr'
      ? 'Katılacağını belirttiğin etkinlik iptal edildi.'
      : locale === 'de'
        ? 'Eine Veranstaltung, für die du angemeldet bist, wurde abgesagt.'
        : 'An event you registered for has been cancelled.';
  }
  if (action === 'event.completed') {
    return item.metadata.canPost === true
      ? locale === 'tr'
        ? 'Katıldığın etkinlik sona erdi. Deneyimini bir etkinlik paylaşımıyla anlat!'
        : locale === 'de'
          ? 'Deine Veranstaltung ist zu Ende. Teile deine Erfahrung in einem Veranstaltungsbeitrag!'
          : 'Your event has ended. Share your experience in an event post!'
      : locale === 'tr'
        ? 'Katıldığın etkinlik sona erdi. Paylaşım yapabilmen için katılımının doğrulanması gerekiyor.'
        : locale === 'de'
          ? 'Deine Veranstaltung ist zu Ende. Zum Posten muss deine Teilnahme bestätigt sein.'
          : 'Your event has ended. Verified attendance is required to post about it.';
  }
  if (
    action === 'hosting.host.direct_assigned' ||
    action === 'hosting.official_host.assigned' ||
    action === 'hosting.official_host.finalized'
  ) {
    return locale === 'tr'
      ? 'Etkinliğin resmî mekânı belirlendi.'
      : locale === 'de'
        ? 'Der offizielle Veranstaltungsort wurde festgelegt.'
        : 'The official event venue has been confirmed.';
  }
  if (
    action === 'hosting.official_host.material_change' ||
    action === 'hosting.assignment.reevaluated'
  ) {
    return locale === 'tr'
      ? 'Etkinliğin resmî mekânı veya saati güncellendi.'
      : locale === 'de'
        ? 'Der offizielle Ort oder die Zeit der Veranstaltung wurde geändert.'
        : 'The official venue or event time has changed.';
  }
  return messages.notificationCenter.types[item.type] ?? item.messageKey;
}

function eventNotificationContext(item: Notification, locale: Locale): string | null {
  if (
    item.metadata.reviewDecision &&
    typeof item.metadata.reason === 'string' &&
    item.metadata.reason.trim()
  ) {
    return `${locale === 'tr' ? 'Gerekçe' : locale === 'de' ? 'Begründung' : 'Reason'}: ${item.metadata.reason}`;
  }
  if (item.type !== 'event_update') return null;
  if (item.metadata.action === 'event.completed' || item.metadata.action === 'event.cancelled') {
    const title = typeof item.metadata.eventTitle === 'string' ? item.metadata.eventTitle : '';
    const reason = typeof item.metadata.reason === 'string' ? item.metadata.reason.trim() : '';
    return [title, reason].filter(Boolean).join(' · ') || null;
  }
  const event = asMetadataRecord(item.metadata.event);
  const business = asMetadataRecord(item.metadata.business);
  const venue = asMetadataRecord(item.metadata.venue);
  const parts = [event?.title, business?.name, venue?.name].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  if (typeof event?.startsAt === 'string') {
    parts.push(formatDateTime(event.startsAt, locale));
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function asMetadataRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function NotificationsPage({
  messages,
  locale,
  homeHref,
}: {
  messages: Messages;
  locale: Locale;
  homeHref: string;
}) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paging = useContinuation(locale);
  async function load(nextPage?: string) {
    const request = paging.start(nextPage);
    setError(null);
    try {
      const response = await fetch(
        '/api/v1/notifications?limit=30' +
          (nextPage ? '&cursor=' + encodeURIComponent(nextPage) : ''),
        {
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        },
      );
      if (!response.ok) throw new Error('load');
      const result = notificationsResponseSchema.parse(await response.json());
      if (!request.active()) return;
      request.done(result.nextCursor);
      setItems((old) =>
        nextPage
          ? [
              ...new Map(
                [...(old ?? []), ...result.notifications].map((v) => [v.publicId, v]),
              ).values(),
            ]
          : result.notifications,
      );
    } catch {
      if (!request.active()) return;
      request.fail();
      if (nextPage) return;
      setItems([]);
      setError(messages.shell.errorBody);
    }
  }

  async function markRead(publicId: string) {
    try {
      await markNotificationRead(publicId);
    } catch {
      setError(messages.shell.errorBody);
      return;
    }
    setItems((current) =>
      (current ?? []).map((item) =>
        item.publicId === publicId ? { ...item, readAt: new Date().toISOString() } : item,
      ),
    );
  }

  async function readAll() {
    setBusy(true);
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((current) =>
        (current ?? []).map((item) => ({ ...item, readAt: item.readAt ?? now })),
      );
    } catch {
      setError(messages.shell.errorBody);
    } finally {
      setBusy(false);
    }
  }

  const [unreadOnly, setUnreadOnly] = useState(false);
  const unread = (items ?? []).filter((item) => !item.readAt).length;

  return (
    <PageContainer>
      <PageHeader
        title={messages.notificationCenter.title}
        lead={messages.notificationCenter.lead}
        actions={
          unread > 0 ? (
            <button
              type="button"
              className="ss-button ss-button--secondary ss-button--sm"
              disabled={busy}
              onClick={() => void readAll()}
            >
              <IconCheck size={16} />
              {messages.shell.markAllRead} {locale === 'tr' ? '(eski bildirimler dahil)' : ''}
            </button>
          ) : null
        }
      />

      <button
        type="button"
        className="ss-button"
        aria-pressed={unreadOnly}
        onClick={() => setUnreadOnly(!unreadOnly)}
      >
        {locale === 'tr'
          ? 'Sadece okunmamışlar'
          : locale === 'de'
            ? 'Nur ungelesene'
            : 'Unread only'}
      </button>
      {unreadOnly && !unread && items ? (
        <p role="status">
          {locale === 'tr'
            ? 'Yüklenenlerde okunmamış bildirim yok.'
            : locale === 'de'
              ? 'Keine ungelesenen Einträge.'
              : 'No unread items loaded.'}
        </p>
      ) : null}
      {error && (items ?? []).length === 0 ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : null}

      {items === null ? (
        <Panel>
          <RowSkeleton count={5} />
        </Panel>
      ) : items.length === 0 && !error ? (
        <EmptyBlock
          icon={<IconBell size={24} />}
          title={messages.shell.notificationsEmpty}
          description={messages.notificationCenter.lead}
        />
      ) : items.length > 0 ? (
        <Panel>
          <ul className="ss-rows">
            {items
              .filter((i) => !unreadOnly || !i.readAt)
              .map((item) => (
                <NotificationItem
                  key={item.publicId}
                  item={item}
                  locale={locale}
                  messages={messages}
                  homeHref={homeHref}
                  onMarkRead={(publicId) => void markRead(publicId)}
                />
              ))}
          </ul>
        </Panel>
      ) : null}
      {paging.more(load)}
    </PageContainer>
  );
}
