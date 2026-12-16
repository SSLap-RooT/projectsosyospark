import React from 'react';
import { notificationsResponseSchema, type Notification } from '@sosyospark/contracts';
import { api } from './runtime';
import { useApp } from './app-context';
import { Pages } from './screen-kit';
import { Button, Card, Txt, useAction } from './ui';
import { useLocale, useMessages } from './locale';
import { dateTime, statusLabel } from './format';
import { routeFromWebUrl } from './web-navigation';
import type { Route } from './routes';

export function notificationRoute(item: Notification): Route | null {
  const meta = item.metadata,
    id = item.entityPublicId;
  if (
    typeof meta.reviewDecision === 'string' &&
    typeof meta.targetPath === 'string' &&
    /^\/(?:etkinlikler\/[^/]+\/yonet|gruplar\/[^/]+\/yonet|kuruluslarim\/[a-f0-9-]+\/(?:yonet|kampanyalar|reklamlar))$/i.test(
      meta.targetPath,
    )
  )
    return routeFromWebUrl(meta.targetPath);
  if (item.type === 'friend_request_received')
    return {
      name: 'friends',
      incoming: true,
      requestId: typeof meta.requestId === 'string' ? meta.requestId : undefined,
      requesterName: item.actor?.username,
    };
  if (item.type === 'friend_request_accepted' || item.type === 'comment_mentioned')
    return item.actor ? { name: 'profile', username: item.actor.username } : null;
  if (item.type === 'organization_announcement' && typeof meta.organizationSlug === 'string')
    return { name: 'organization', slug: meta.organizationSlug };
  if (item.type === 'organization_campaign' && id) return { name: 'campaign', id };
  if (item.type === 'system_message')
    return id
      ? { name: 'systemMessage', id }
      : meta.ctaPath === '/pasaport'
        ? { name: 'passport' }
        : null;
  if (item.entityType === 'post' && id) return { name: 'post', id };
  if (item.type === 'group_membership') return { name: 'myGroups' };
  if (item.type === 'event_update' || item.type === 'event_reminder') {
    const event =
      typeof meta.event === 'object' && meta.event !== null
        ? (meta.event as Record<string, unknown>)
        : null;
    if (meta.action === 'event.promoted' && typeof meta.ticketId === 'string')
      return { name: 'ticket', id: meta.ticketId };
    const slug = event?.slug ?? meta.eventSlug;
    return typeof slug === 'string' && slug
      ? { name: 'event', slug }
      : { name: item.type === 'event_reminder' ? 'calendar' : 'myEvents' };
  }
  if (item.type === 'auction_result') return id ? { name: 'auction', id } : { name: 'myBids' };
  if (item.type === 'organization_approval' || item.type === 'ad_approval')
    return { name: 'myOrganizations' };
  if (item.type === 'premium_update') return { name: 'premiumHistory' };
  if (item.type === 'moderation_update') return { name: 'myAppeals' };
  return null;
}
export function NativeNotificationsPage() {
  const { busy, run } = useAction(),
    { navigate } = useApp(),
    { locale } = useLocale(),
    m = useMessages();
  return (
    <Pages
      identity="notifications"
      load={async (cursor) => {
        const data = await api(
          `/api/v1/notifications?limit=30${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          notificationsResponseSchema.parse,
        );
        return { items: data.notifications, nextCursor: data.nextCursor };
      }}
      itemKey={(notice) => notice.publicId}
      empty={m.shell.notificationsEmpty}
      header={
        <>
          <Txt large>{m.notificationsLabel}</Txt>
          <Button
            secondary
            title="Tümünü okundu işaretle (eski bildirimler dahil)"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await api('/api/v1/notifications/read-all', { method: 'POST' });
                navigate({ name: 'notifications' });
              })
            }
          />
        </>
      }
      render={(notice, refresh) => {
        const target = notificationRoute(notice);
        return (
          <Card>
            <Txt large>
              {notice.metadata.action === 'event.followed'
                ? 'Takip ettiğin yeni plan · ' + String(notice.metadata.eventTitle ?? '')
                : notice.metadata.action === 'event.promoted'
                  ? 'Sıran geldi, yerin ayrıldı'
                  : notice.type === 'friend_request_received' && locale === 'tr'
                    ? 'Arkadaşlık isteği gönderdi'
                    : typeof notice.metadata.subject === 'string'
                      ? notice.metadata.subject
                      : ((m.notificationCenter.types as Readonly<Record<string, string>>)[
                          notice.type
                        ] ?? 'Yeni bildirim')}
            </Txt>
            {notice.actor ? <Txt>{notice.actor.displayName}</Txt> : null}
            {notice.metadata.action === 'event.promoted' ? (
              <Txt>
                {[
                  notice.metadata.eventTitle,
                  typeof notice.metadata.startsAt === 'string'
                    ? new Date(notice.metadata.startsAt).toLocaleString('tr-TR', {
                        timeZone: 'Europe/Istanbul',
                      })
                    : '',
                  notice.metadata.venue,
                ]
                  .filter((v) => typeof v === 'string' && v)
                  .join(' · ')}
              </Txt>
            ) : null}
            {typeof notice.metadata.title === 'string' ? <Txt>{notice.metadata.title}</Txt> : null}
            {typeof notice.metadata.reviewDecision === 'string' ? (
              <Txt>{statusLabel(notice.metadata.reviewDecision)}</Txt>
            ) : null}
            {typeof notice.metadata.body === 'string' ? <Txt>{notice.metadata.body}</Txt> : null}
            {typeof notice.metadata.reason === 'string' ? (
              <Txt>{notice.metadata.reason}</Txt>
            ) : null}
            <Txt muted>
              {dateTime(notice.createdAt)}
              {notice.readAt ? '' : ' · Yeni'}
            </Txt>
            <Button
              secondary
              title={target ? 'Görüntüle' : 'Okundu işaretle'}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/notifications/${notice.publicId}/read`, { method: 'POST' });
                  if (target) navigate(target);
                  else refresh();
                })
              }
            />
          </Card>
        );
      }}
    />
  );
}
