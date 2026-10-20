'use client';

import type { Notification } from '@sosyospark/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../components/format';
import { IconBell, IconCheck, IconComment } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { conversationPath, groupChatPath, systemMessagePath } from '../auth/routes';
import {
  fetchNotificationPreview,
  markAllNotificationsRead,
  markNotificationRead,
} from '../feed/feed-api';
import { NotificationItem } from '../feed/notifications-page';
import type { Locale, Messages } from '../locale';
import { fetchConversations } from '../messages/dm-api';
import { useMessenger } from '../messages/messenger-dock';
import { fetchGroupChatRooms } from '../groups/group-chat-api';
import { fetchSystemMessages } from '../messages/system-messages-api';

type InboxView = 'messages' | 'notifications' | null;

const emptyMessages = {
  tr: 'Henüz mesajınız yok.',
  en: 'No messages yet.',
  de: 'Noch keine Nachrichten.',
} as const;

type MessagePreview = {
  key: string;
  href: string;
  title: string;
  preview: string;
  date: string | null;
  unread: boolean;
  avatar: string | null;
};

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
  const messenger = useMessenger();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<InboxView>(null);
  const [conversations, setConversations] = useState<MessagePreview[] | null>(null);
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [messageError, setMessageError] = useState(false);
  const [notificationError, setNotificationError] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const messageRequest = useRef(0);
  const notificationRequest = useRef(0);

  const loadMessages = useCallback(async () => {
    const id = ++messageRequest.current;
    setMessageError(false);
    try {
      const results = await Promise.allSettled([
        fetchConversations(),
        fetchGroupChatRooms(),
        fetchSystemMessages(false, true),
      ]);
      if (id !== messageRequest.current) return;
      const [direct, groups, system] = results;
      const systemItems =
        system.status === 'fulfilled'
          ? system.value.messages.filter((item) => !item.readAt && !item.archivedAt)
          : [];
      setMessageError(results.some((result) => result.status === 'rejected'));
      const items: MessagePreview[] = [
        ...(direct.status === 'fulfilled'
          ? direct.value.map((item) => ({
              key: `dm-${item.publicId}`,
              href: conversationPath(locale, item.publicId),
              title: item.peer.displayName,
              preview: item.lastMessagePreview ?? `@${item.peer.username}`,
              date: item.lastMessageAt,
              unread: item.unreadCount > 0,
              avatar: item.peer.avatar.avatarUrl,
            }))
          : []),
        ...(groups.status === 'fulfilled'
          ? groups.value.map((item) => ({
              key: `group-${item.groupSlug}-${item.channelSlug}`,
              href: groupChatPath(locale, item.groupSlug, item.channelSlug),
              title: `${item.groupName} · #${item.channelSlug}`,
              preview: item.lastMessagePreview ?? '',
              date: item.lastMessageAt,
              unread: item.unreadCount > 0,
              avatar: null,
            }))
          : []),
        ...systemItems.map((item) => ({
          key: `system-${item.publicId}`,
          href: systemMessagePath(locale, item.publicId),
          title: `${item.senderLabel} · ${item.subject}`,
          preview: item.preview,
          date: item.createdAt,
          unread: !item.readAt,
          avatar: null,
        })),
      ];
      setConversations(
        items.sort(
          (a, b) =>
            Number(b.unread) - Number(a.unread) || (b.date ?? '').localeCompare(a.date ?? ''),
        ),
      );
    } catch {
      if (id !== messageRequest.current) return;
      setMessageError(true);
      setConversations([]);
    }
  }, [locale]);

  const loadNotifications = useCallback(async () => {
    const id = ++notificationRequest.current;
    setNotificationError(false);
    try {
      const result = await fetchNotificationPreview();
      if (id === notificationRequest.current) setNotifications(result);
    } catch {
      if (id !== notificationRequest.current) return;
      setNotificationError(true);
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    if (view === 'messages') void loadMessages();
    return () => {
      messageRequest.current++;
    };
  }, [loadMessages, messageRevision, notificationRevision, view]);

  useEffect(() => {
    if (view === 'notifications') void loadNotifications();
    return () => {
      notificationRequest.current++;
    };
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
        onClick={() => {
          if (messenger?.showList()) {
            setView(null);
            return;
          }
          if (messenger) {
            setView(null);
            router.push(messagesHref);
          } else setView((current) => (current === 'messages' ? null : 'messages'));
        }}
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
  items: MessagePreview[] | null;
  error: boolean;
  onSelect: () => void;
}) {
  if (items === null) return <PanelStatus>{messages.feed.loading}</PanelStatus>;
  if (items.length === 0)
    return <PanelStatus>{error ? messages.shell.errorBody : emptyMessages[locale]}</PanelStatus>;

  return (
    <>
      {error ? <PanelStatus>{messages.shell.errorBody}</PanelStatus> : null}
      <ul className="app-inbox__list">
        {items.slice(0, 8).map((item) => (
          <li key={item.key}>
            <Link
              className={`app-inbox__conversation${item.unread ? ' is-unread' : ''}`}
              href={item.href}
              onClick={onSelect}
            >
              <UserAvatar name={item.title} src={item.avatar} size="sm" />
              <span className="app-inbox__conversation-main">
                <span className="app-inbox__conversation-top">
                  <strong>{item.title}</strong>
                  {item.date ? <time>{formatRelative(item.date, locale)}</time> : null}
                </span>
                <span>{item.preview}</span>
              </span>
              {item.unread ? <i aria-label={messages.shell.unread} /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </>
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
