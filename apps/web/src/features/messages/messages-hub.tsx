'use client';

import type { GroupChatRoom } from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { formatRelative } from '../../components/format';
import { EmptyBlock, InlineAlert, Panel, RowSkeleton, TabNav } from '../../components/ui';
import { groupChatPath, messagesTabPath } from '../auth/routes';
import type { Locale } from '../locale';
import { fetchGroupChatRooms } from '../groups/group-chat-api';
import { fetchUnreadCounts } from './dm-api';
import { ConversationList } from './conversation-list';
import { acquireRealtimeStream } from './realtime-stream';
import { SystemMessageListPage } from './system-messages-pages';

const copy = {
  tr: {
    title: 'Mesajlar',
    lead: 'Arkadaşlarınla özel yazış, grup kanallarını takip et, sistem bildirimlerini oku.',
    dm: 'Özel Sohbetler',
    groups: 'Grup Sohbetleri',
    system: 'Sistem',
    emptyDm: 'Henüz özel sohbetin yok. Arkadaşlarının profilinden mesaj gönder.',
    emptyGroups: 'Katıldığın grupların kanalları burada görünür.',
    error: 'Sohbetler yüklenemedi.',
  },
  en: {
    title: 'Messages',
    lead: 'Chat with friends, follow group channels, and read system messages.',
    dm: 'Direct',
    groups: 'Groups',
    system: 'System',
    emptyDm: 'No direct chats yet. Message a friend from their profile.',
    emptyGroups: 'Channels from groups you joined appear here.',
    error: 'Conversations could not be loaded.',
  },
  de: {
    title: 'Nachrichten',
    lead: 'Schreibe mit Freunden, folge Gruppenkanälen und lies Systemnachrichten.',
    dm: 'Direkt',
    groups: 'Gruppen',
    system: 'System',
    emptyDm: 'Noch keine Direktchats. Schreibe einem Freund über das Profil.',
    emptyGroups: 'Kanäle deiner Gruppen erscheinen hier.',
    error: 'Unterhaltungen konnten nicht geladen werden.',
  },
} as const;

export function MessagesHubPage({
  locale,
  tab,
}: {
  locale: Locale;
  tab: 'dm' | 'groups' | 'system';
}) {
  const t = copy[locale];
  const [counts, setCounts] = useState({ dm: 0, group: 0, system: 0 });

  useEffect(() => {
    let mounted = true;
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      void fetchUnreadCounts({ force: true })
        .then((result) => {
          if (mounted && request === generation)
            setCounts({ dm: result.dm, group: result.group, system: result.system });
        })
        .catch(() => undefined);
    };
    refresh();
    const stream = typeof EventSource === 'undefined' ? null : acquireRealtimeStream();
    for (const type of [
      'message.created',
      'group_chat.message.created',
      'unread_count.updated',
      'open',
    ])
      stream?.addEventListener(type, refresh);
    return () => {
      mounted = false;
      stream?.close();
    };
  }, [tab]);

  const tabs = [
    {
      href: messagesTabPath(locale, 'dm'),
      label: t.dm,
      active: tab === 'dm',
      ...(counts.dm > 0 ? { count: counts.dm } : {}),
    },
    {
      href: messagesTabPath(locale, 'groups'),
      label: t.groups,
      active: tab === 'groups',
      ...(counts.group > 0 ? { count: counts.group } : {}),
    },
    {
      href: messagesTabPath(locale, 'system'),
      label: t.system,
      active: tab === 'system',
      ...(counts.system > 0 ? { count: counts.system } : {}),
    },
  ];

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
      </header>
      <TabNav items={tabs} label={t.title} />
      {tab === 'dm' ? <ConversationList locale={locale} /> : null}
      {tab === 'groups' ? <GroupChatList locale={locale} /> : null}
      {tab === 'system' ? <SystemMessageListPage locale={locale} embedded /> : null}
    </div>
  );
}

function GroupChatList({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [items, setItems] = useState<GroupChatRoom[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchGroupChatRooms());
    } catch {
      setError(t.error);
      setItems([]);
    }
  }, [t.error]);

  useEffect(() => {
    void load();
    if (typeof EventSource === 'undefined') return undefined;
    const stream = acquireRealtimeStream();
    stream.addEventListener('group_chat.message.created', () => void load());
    stream.addEventListener('unread_count.updated', () => void load());
    return () => stream.close();
  }, [load]);

  if (items === null) {
    return (
      <Panel>
        <RowSkeleton count={4} />
      </Panel>
    );
  }

  return (
    <>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {items.length === 0 ? (
        <EmptyBlock title={t.emptyGroups} />
      ) : (
        <ul className="dm-list">
          {items.map((item) => (
            <li key={item.groupSlug}>
              <Link
                className="dm-row"
                href={groupChatPath(locale, item.groupSlug, item.channelSlug)}
              >
                <span className="dm-row__main">
                  <span className="dm-row__top">
                    <strong>{item.groupName}</strong>
                    {item.lastMessageAt ? (
                      <time>{formatRelative(item.lastMessageAt, locale)}</time>
                    ) : null}
                  </span>
                  <span className="dm-row__preview">
                    #{item.channelSlug}
                    {item.lastMessagePreview ? ` · ${item.lastMessagePreview}` : ''}
                  </span>
                </span>
                {item.unreadCount > 0 ? (
                  <span className="dm-row__unread">{item.unreadCount}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
