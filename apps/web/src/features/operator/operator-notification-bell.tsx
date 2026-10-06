'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { IconBell } from '../../components/icons';
import { fetchUnreadCount, primeUnreadCount, NOTIFICATION_COUNT_CHANGED } from '../feed/feed-api';
import type { Locale } from '../locale';
import { operatorSectionPath, type OperatorKind } from './operator-routes';

export function OperatorNotificationBell({
  locale,
  kind,
  userId,
}: {
  locale: Locale;
  kind: OperatorKind;
  userId: string;
}) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      void fetchUnreadCount({ force: true })
        .then((value) => {
          if (mounted) setCount(value);
        })
        .catch(() => undefined);
    };
    refresh();
    const stream =
      typeof EventSource === 'undefined'
        ? null
        : new EventSource('/api/v1/realtime/stream', { withCredentials: true });
    const created = (event: Event) => {
      try {
        const payload = JSON.parse(String((event as MessageEvent).data)) as {
          unreadCount?: unknown;
        };
        if (
          typeof payload.unreadCount === 'number' &&
          Number.isSafeInteger(payload.unreadCount) &&
          payload.unreadCount >= 0
        ) {
          primeUnreadCount(payload.unreadCount);
          if (mounted) setCount(payload.unreadCount);
        } else refresh();
      } catch {
        refresh();
      }
    };
    stream?.addEventListener('notification.created', created);
    stream?.addEventListener('notification.unread_count_invalidated', refresh);
    stream?.addEventListener('open', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener(NOTIFICATION_COUNT_CHANGED, refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      mounted = false;
      stream?.close();
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(NOTIFICATION_COUNT_CHANGED, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId]);
  const label =
    locale === 'en' ? 'Notifications' : locale === 'de' ? 'Benachrichtigungen' : 'Bildirimler';
  const unread = locale === 'en' ? 'unread' : locale === 'de' ? 'ungelesen' : 'okunmamış';
  return (
    <Link
      className={`operator-notification-bell${count > 0 ? ' has-unread' : ''}`}
      href={operatorSectionPath(locale, kind, 'notifications')}
      aria-label={count ? `${label}: ${count} ${unread}` : label}
      title={label}
    >
      <IconBell size={22} />
      {count > 0 ? (
        <span className="operator-notification-bell__count" aria-hidden="true">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  );
}
