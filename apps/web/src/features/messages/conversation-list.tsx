'use client';

import type { DmConversation } from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../components/format';
import { UserAvatar } from '../../components/ui';
import { conversationPath } from '../auth/routes';
import type { Locale } from '../locale';
import { fetchConversationPage } from './dm-api';
import { messengerCopy } from './messenger-copy';
import { acquireRealtimeStream } from './realtime-stream';

export function ConversationList({
  locale,
  onSelect,
}: {
  locale: Locale;
  onSelect?: (conversation: DmConversation) => void;
}) {
  const t = messengerCopy[locale];
  const [items, setItems] = useState<DmConversation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [search, find] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      find(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const request = useRef(0);
  const count = useRef(0);
  const load = useCallback(async () => {
    const generation = ++request.current;
    setError(false);
    try {
      let page = search
        ? await fetchConversationPage(undefined, search)
        : await fetchConversationPage();
      const result = [...page.conversations];
      // Refresh loaded pages too, not just the first 30 conversations.
      while (page.nextCursor && result.length < count.current) {
        page = await fetchConversationPage(page.nextCursor, search || undefined);
        if (generation !== request.current) return;
        result.push(...page.conversations);
      }
      if (generation !== request.current) return;
      const unique = [...new Map(result.map((item) => [item.publicId, item])).values()];
      count.current = unique.length;
      setItems(unique);
      setCursor(page.nextCursor);
    } catch {
      if (generation === request.current) setError(true);
    } finally {
      if (generation === request.current) setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    count.current = 0;
    setCursor(null);
    setItems([]);
    setLoading(true);
    const cancelLoad = () => {
      request.current++;
    };
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 180);
    };
    const visible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const stream = typeof EventSource === 'undefined' ? null : acquireRealtimeStream();
    for (const type of [
      'message.created',
      'conversation.updated',
      'unread_count.updated',
      'open',
    ]) {
      stream?.addEventListener(type, refresh);
    }
    document.addEventListener('visibilitychange', visible);
    return () => {
      cancelLoad();
      clearTimeout(timer);
      stream?.close();
      document.removeEventListener('visibilitychange', visible);
    };
  }, [load]);

  async function more() {
    if (!cursor || loading) return;
    const generation = ++request.current;
    setLoading(true);
    setError(false);
    try {
      const page = await fetchConversationPage(cursor, search || undefined);
      if (generation !== request.current) return;
      setItems((current) => {
        const next = [
          ...new Map(
            [...current, ...page.conversations].map((item) => [item.publicId, item]),
          ).values(),
        ];
        count.current = next.length;
        return next;
      });
      setCursor(page.nextCursor);
    } catch {
      if (generation === request.current) setError(true);
    } finally {
      if (generation === request.current) setLoading(false);
    }
  }

  const term = query.trim().toLocaleLowerCase(locale);
  const filtered = items.filter((item) =>
    `${item.peer.displayName} ${item.peer.username}`.toLocaleLowerCase(locale).includes(term),
  );
  return (
    <div className="messenger-list">
      <div className="messenger-list__search">
        <input
          type="search"
          maxLength={80}
          aria-label={t.search}
          placeholder={t.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="messenger-list__scroll">
        {error ? (
          <p role="alert" className="messenger-status">
            {t.error}{' '}
            <button type="button" onClick={() => void load()}>
              {t.retry}
            </button>
          </p>
        ) : null}
        {!items.length && loading ? (
          <p className="messenger-status" role="status">
            {t.loading}
          </p>
        ) : null}
        {!loading && !filtered.length && !error ? (
          <p className="messenger-status">{query ? t.noResults : t.empty}</p>
        ) : null}
        <ul className="messenger-list__items">
          {filtered.map((item) => (
            <li key={item.publicId}>
              <Link
                className={`messenger-row${item.unreadCount ? ' is-unread' : ''}`}
                href={conversationPath(locale, item.publicId)}
                onClick={(event) => {
                  if (
                    onSelect &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey &&
                    !event.altKey
                  ) {
                    event.preventDefault();
                    onSelect(item);
                  }
                }}
              >
                <UserAvatar
                  name={item.peer.displayName}
                  src={item.peer.avatar.avatarUrl}
                  size="md"
                />
                <span className="messenger-row__main">
                  <span className="messenger-row__top">
                    <strong>{item.peer.displayName}</strong>
                    <small>{item.context?.type === 'event' ? 'Etkinlik' : 'Özel'}</small>
                    {item.lastMessageAt ? (
                      <time dateTime={item.lastMessageAt}>
                        {formatRelative(item.lastMessageAt, locale)}
                      </time>
                    ) : null}
                  </span>
                  <span className="messenger-row__preview">
                    {item.lastMessagePreview ?? `@${item.peer.username}`}
                  </span>
                </span>
                {item.unreadCount > 0 ? (
                  <span className="messenger-count">
                    {item.unreadCount > 99 ? '99+' : item.unreadCount}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
        {cursor ? (
          <button
            className="messenger-more"
            type="button"
            disabled={loading}
            onClick={() => void more()}
          >
            {loading ? t.loading : t.more}
          </button>
        ) : null}
      </div>
    </div>
  );
}
