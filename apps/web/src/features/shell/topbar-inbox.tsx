'use client';

import type { DmConversation, Notification } from '@sosyospark/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../components/format';
import { IconBell, IconCheck, IconComment } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { conversationPath } from '../auth/routes';
import {
  fetchNotificationPreview,
  markAllNotificationsRead,
  markNotificationRead,
} from '../feed/feed-api';
import { NotificationItem } from '../feed/notifications-page';
import type { Locale, Messages } from '../locale';
import { fetchConversations } from '../messages/dm-api';

type InboxView = 'messages' | 'notifications' | null;

const emptyMessages = {
  tr: 'Henüz özel sohbetin yok.',
  en: 'No direct conversations yet.',
  de: 'Noch keine Direktnachrichten.',
} as const;

export function TopbarInbox({
  locale,
  messages,
  homeHref,
  messagesHref,
  notificationsHref,
  messageUnreadCount,
  notificationUnreadCount,
  messageRevision,
  notificationRevision,
  onNotificationsChanged,
}: {
  locale: Locale;
  messages: Messages;
  homeHref: string;
  messagesHref: string;
  notificationsHref: string;
  messageUnreadCount: number;
  notificationUnreadCount: number;
  messageRevision: number;
  notificationRevision: number;
  onNotificationsChanged: () => void;
}) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<InboxView>(null);
  const [conversations, setConversations] = useState<DmConversation[] | null>(null);
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [messageError, setMessageError] = useState(false);
  const [notificationError, setNotificationError] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const loadMessages = useCallback(async () => {
    setMessageError(false);
    try {
      setConversations(await fetchConversations());
    } catch {
      setMessageError(true);
      setConversations([]);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setNotificationError(false);
    try {
      setNotifications(await fetchNotificationPreview());
    } catch {
      setNotificationError(true);
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    if (view === 'messages') void loadMessages();
  }, [loadMessages, messageRevision, view]);

  useEffect(() => {
    if (view === 'notifications') void loadNotifications();
  }, [loadNotifications, notificationRevision, view]);

  useEffect(() => {
    if (!view) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setView(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setView(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [view]);

  async function readNotification(publicId: string) {
    await markNotificationRead(publicId);
    const now = new Date().toISOString();
    setNotifications((current) =>
      (current ?? []).map((item) =>
        item.publicId === publicId ? { ...item, readAt: item.readAt ?? now } : item,
      ),
    );
    onNotificationsChanged();
  }

  async function readAllNotifications() {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setNotifications((current) =>
        (current ?? []).map((item) => ({ ...item, readAt: item.readAt ?? now })),
      );
      onNotificationsChanged();
    } finally {
      setMarkingAll(false);
    }
  }

  const panelId = `topbar-${view ?? 'closed'}-panel`;
  const previewUnread = (notifications ?? []).some((item) => !item.readAt);

  return (
    <div className="app-inbox" ref={rootRef}>
      <button
        type="button"
        className={`app-iconbtn${view === 'messages' ? ' is-active' : ''}`}
        aria-label={messages.desktopNav.messages}
        aria-expanded={view === 'messages'}
        aria-controls={view === 'messages' ? panelId : undefined}
        onClick={() => setView((current) => (current === 'messages' ? null : 'messages'))}
      >
        <IconComment size={22} />
        {messageUnreadCount > 0 ? <UnreadBadge count={messageUnreadCount} /> : null}
      </button>

      <button
        type="button"
        className={`app-iconbtn${view === 'notifications' ? ' is-active' : ''}`}
        aria-label={messages.a11y.openNotifications}
        aria-expanded={view === 'notifications'}
        aria-controls={view === 'notifications' ? panelId : undefined}
        onClick={() => setView((current) => (current === 'notifications' ? null : 'notifications'))}
      >
        <IconBell size={22} />
        {notificationUnreadCount > 0 ? <UnreadBadge count={notificationUnreadCount} /> : null}
      </button>

      {view ? (
        <>
          <button
            type="button"
            className="app-inbox__backdrop"
            aria-label={messages.closeLabel}
            onClick={() => setView(null)}
          />
          <section
            id={panelId}
            className="app-inbox__panel"
            role="dialog"
            aria-modal={false}
            aria-labelledby={`${panelId}-title`}
          >
            <header className="app-inbox__head">
              <h2 id={`${panelId}-title`}>
                {view === 'messages'
                  ? messages.desktopNav.messages
                  : messages.notificationCenter.title}
              </h2>
              <div className="app-inbox__head-actions">
                {view === 'notifications' && previewUnread ? (
                  <button
                    type="button"
                    className="app-inbox__text-action"
                    disabled={markingAll}
                    onClick={() => void readAllNotifications()}
                  >
                    <IconCheck size={16} />
                    {messages.shell.markAllRead}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="app-inbox__close"
                  aria-label={messages.closeLabel}
                  onClick={() => setView(null)}
                >
                  ×
                </button>
              </div>
            </header>

            <div className="app-inbox__body">
              {view === 'messages' ? (
                <MessagesPreview
                  locale={locale}
                  messages={messages}
                  items={conversations}
                  error={messageError}
                  onSelect={() => setView(null)}
                />
              ) : (
                <NotificationsPreview
                  locale={locale}
                  messages={messages}
                  homeHref={homeHref}
                  items={notifications}
                  error={notificationError}
                  onMarkRead={readNotification}
                  onNavigate={(item, href) => {
                    void (async () => {
                      try {
                        if (!item.readAt) await readNotification(item.publicId);
                      } finally {
                        setView(null);
                        router.push(href);
                      }
                    })();
                  }}
                />
              )}
            </div>

            <footer className="app-inbox__foot">
              <Link
                href={view === 'messages' ? messagesHref : notificationsHref}
                onClick={() => setView(null)}
              >
                {messages.shell.viewAll}
              </Link>
            </footer>
          </section>
        </>
      ) : null}
    </div>
  );
}

function UnreadBadge({ count }: { count: number }) {
  return <span className="app-iconbtn__badge">{count > 99 ? '99+' : count}</span>;
}

function MessagesPreview({
  locale,
  messages,
  items,
  error,
  onSelect,
}: {
  locale: Locale;
  messages: Messages;
  items: DmConversation[] | null;
  error: boolean;
  onSelect: () => void;
}) {
  if (items === null) return <PanelStatus>{messages.feed.loading}</PanelStatus>;
  if (error) return <PanelStatus>{messages.shell.errorBody}</PanelStatus>;
  if (items.length === 0) return <PanelStatus>{emptyMessages[locale]}</PanelStatus>;

  return (
    <ul className="app-inbox__list">
      {items.slice(0, 8).map((item) => (
        <li key={item.publicId}>
          <Link
            className={`app-inbox__conversation${item.unreadCount > 0 ? ' is-unread' : ''}`}
            href={conversationPath(locale, item.publicId)}
            onClick={onSelect}
          >
            <UserAvatar name={item.peer.displayName} src={item.peer.avatar.avatarUrl} size="sm" />
            <span className="app-inbox__conversation-main">
              <span className="app-inbox__conversation-top">
                <strong>{item.peer.displayName}</strong>
                {item.lastMessageAt ? (
                  <time>{formatRelative(item.lastMessageAt, locale)}</time>
                ) : null}
              </span>
              <span>{item.lastMessagePreview ?? `@${item.peer.username}`}</span>
            </span>
            {item.unreadCount > 0 ? <i aria-label={messages.shell.unread} /> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function NotificationsPreview({
  locale,
  messages,
  homeHref,
  items,
  error,
  onMarkRead,
  onNavigate,
}: {
  locale: Locale;
  messages: Messages;
  homeHref: string;
  items: Notification[] | null;
  error: boolean;
  onMarkRead: (publicId: string) => Promise<void>;
  onNavigate: (item: Notification, href: string) => void;
}) {
  if (items === null) return <PanelStatus>{messages.feed.loading}</PanelStatus>;
  if (error) return <PanelStatus>{messages.shell.errorBody}</PanelStatus>;
  if (items.length === 0) return <PanelStatus>{messages.shell.notificationsEmpty}</PanelStatus>;

  return (
    <ul className="app-inbox__list app-inbox__list--notifications">
      {items.map((item) => (
        <NotificationItem
          key={item.publicId}
          item={item}
          locale={locale}
          messages={messages}
          homeHref={homeHref}
          onMarkRead={onMarkRead}
          onNavigate={onNavigate}
        />
      ))}
    </ul>
  );
}

function PanelStatus({ children }: { children: string }) {
  return <p className="app-inbox__status">{children}</p>;
}
