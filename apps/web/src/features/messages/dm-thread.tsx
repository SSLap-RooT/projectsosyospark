'use client';

import type { DmConversation, DmMessage } from '@sosyospark/contracts';
import { dmMessageSchema } from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, useId, type KeyboardEvent } from 'react';
import { IconSend } from '../../components/icons';
import { ChatRulesHint } from '../chat/chat-rules-hint';
import {
  CHAT_COOLDOWN_SECONDS,
  ChatApiError,
  chatSafetyMessage,
  clientChatCooldownRemaining,
  startClientChatCooldown,
} from '../chat/chat-safety';
import { useChatCooldownRemaining } from '../chat/use-chat-cooldown';
import { EmptyBlock, InlineAlert, Note, Panel, RowSkeleton, UserAvatar } from '../../components/ui';
import { authPath, conversationPath, publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import {
  createEventConversationMessageReport,
  createEventConversationPeerReport,
} from '../moderation/moderation-api';
import { ReportDialog } from '../moderation/report-dialog';
import {
  fetchConversation,
  fetchDmMessages,
  markConversationRead,
  openConversation,
  sendDmMessage,
} from './dm-api';
import { acquireRealtimeStream } from './realtime-stream';
import { messengerCopy } from './messenger-copy';

const copy = {
  tr: {
    back: 'Mesajlar',
    empty: 'Henüz mesaj yok. İlk mesajı sen yaz.',
    placeholder: 'Mesaj yaz…',
    send: 'Gönder',
    unfriended: 'Bu kullanıcıyla artık arkadaş olmadığınız için yeni mesaj gönderemezsiniz.',
    blocked: 'Bu sohbet blok nedeniyle kapalı.',
    restricted: 'Mesajlaşma şu anda kısıtlı.',
    unavailable: 'Bu kişiye mesaj gönderilemiyor.',
    error: 'Sohbet yüklenemedi.',
    eventTitle: 'Etkinlik Sohbeti',
    eventEmpty:
      'Henüz mesaj yok. Buluşma yeri veya etkinlikle ilgili bir detayı organizatöre sorabilirsin.',
    eventUnavailable: 'Bu etkinlik sohbetinde artık yeni mesaj gönderemezsin.',
    eventClosed: 'Etkinlik sona erdiği için bu sohbet kapandı.',
    continueInDm: 'Normal sohbette devam et',
    dmOpened: 'Normal sohbet açıldı, buradan yazabilirsin.',
    dmFailed: 'Normal sohbet açılamadı.',
    actions: 'Sohbet işlemleri',
    messageActions: 'Mesaj işlemleri',
    reportUser: 'Kullanıcıyı Şikayet Et',
    reportMessage: 'Mesajı Şikayet Et',
    reportSuccess: 'Şikayetin incelemeye alındı.',
  },
  en: {
    back: 'Messages',
    empty: 'No messages yet. Write the first one.',
    placeholder: 'Write a message…',
    send: 'Send',
    unfriended: 'You can no longer send messages because you are not friends.',
    blocked: 'This chat is closed because of a block.',
    restricted: 'Messaging is currently restricted.',
    unavailable: 'You cannot message this person.',
    error: 'Chat could not be loaded.',
    eventTitle: 'Event Chat',
    eventEmpty: 'No messages yet. Ask the organizer about the meeting point or event details.',
    eventUnavailable: 'You can no longer send new messages in this event chat.',
    eventClosed: 'This chat closed when the event ended.',
    continueInDm: 'Continue in a direct chat',
    dmOpened: 'Direct chat opened, you can write there.',
    dmFailed: 'The direct chat could not be opened.',
    actions: 'Chat actions',
    messageActions: 'Message actions',
    reportUser: 'Report User',
    reportMessage: 'Report Message',
    reportSuccess: 'Your report is under review.',
  },
  de: {
    back: 'Nachrichten',
    empty: 'Noch keine Nachrichten. Schreib die erste.',
    placeholder: 'Nachricht schreiben…',
    send: 'Senden',
    unfriended: 'Du kannst keine neuen Nachrichten senden, weil ihr keine Freunde mehr seid.',
    blocked: 'Dieser Chat ist wegen einer Blockierung geschlossen.',
    restricted: 'Nachrichten sind derzeit eingeschränkt.',
    unavailable: 'Du kannst dieser Person nicht schreiben.',
    error: 'Chat konnte nicht geladen werden.',
    eventTitle: 'Veranstaltungs-Chat',
    eventEmpty:
      'Noch keine Nachrichten. Frage den Organisator nach dem Treffpunkt oder Veranstaltungsdetails.',
    eventUnavailable:
      'Du kannst in diesem Veranstaltungs-Chat keine neuen Nachrichten mehr senden.',
    eventClosed: 'Dieser Chat wurde mit dem Ende der Veranstaltung geschlossen.',
    continueInDm: 'Im Direktchat fortsetzen',
    dmOpened: 'Direktchat geöffnet, du kannst dort schreiben.',
    dmFailed: 'Der Direktchat konnte nicht geöffnet werden.',
    actions: 'Chat-Aktionen',
    messageActions: 'Nachrichtenaktionen',
    reportUser: 'Benutzer melden',
    reportMessage: 'Nachricht melden',
    reportSuccess: 'Deine Meldung wird geprüft.',
  },
} as const;

export function DirectThreadPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  return <DmThread key={publicId} locale={locale} publicId={publicId} />;
}

export function EventThreadPanel({
  locale,
  publicId,
  eventTitle,
  readOnlyMessage,
}: {
  locale: Locale;
  publicId: string;
  eventTitle: string;
  readOnlyMessage?: string | null;
}) {
  return (
    <DmThread
      key={publicId}
      locale={locale}
      publicId={publicId}
      eventTitle={eventTitle}
      readOnlyMessage={readOnlyMessage ?? null}
    />
  );
}

export function DmThread({
  locale,
  publicId,
  eventTitle,
  readOnlyMessage,
  dock = false,
  active = true,
  onPeerName,
}: {
  locale: Locale;
  publicId: string;
  eventTitle?: string;
  readOnlyMessage?: string | null;
  dock?: boolean;
  active?: boolean;
  onPeerName?: (name: string) => void;
}) {
  const t = copy[locale];
  const mt = messengerCopy[locale];
  const composerId = useId();
  const embeddedForEvent = Boolean(eventTitle);
  const [conversation, setConversation] = useState<DmConversation | null>(null);
  // The thread can move to a direct chat when an event chat closes; every fetch
  // below follows this id, not the (unchanged) prop.
  const [threadId, setThreadId] = useState(publicId);
  const [items, setItems] = useState<DmMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const remaining = useChatCooldownRemaining();
  const scroller = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const sendingRef = useRef(false);
  const itemsRef = useRef<DmMessage[]>([]);
  const requestRef = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;
  const cursorRef = useRef<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [connected, setConnected] = useState(true);
  const [newMessages, setNewMessages] = useState(false);
  const atBottom = useRef(true);
  const readMarker = useRef<string | null>(null);
  const readPending = useRef(false);
  const scrollRestore = useRef<{ height: number; top: number } | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    kind: 'peer' | 'message';
    publicId: string;
  } | null>(null);
  const [openingDm, setOpeningDm] = useState(false);

  const load = useCallback(async () => {
    const generation = ++requestRef.current;
    const baseline = itemsRef.current;
    const knownIds = new Set(baseline.map((item) => item.publicId));
    const newest = baseline.at(-1)?.publicId;
    try {
      const [thread, initial] = await Promise.all([
        fetchConversation(threadId),
        fetchDmMessages(threadId),
      ]);
      let page = initial;
      let fresh = page.messages;
      // SSE has no replay log. Catch up across as many pages as needed after a
      // disconnected tab, including gaps larger than the latest message page.
      while (
        page.nextCursor &&
        (fresh.length < baseline.length ||
          (newest && !fresh.some((item) => item.publicId === newest)))
      ) {
        page = await fetchDmMessages(threadId, page.nextCursor);
        if (generation !== requestRef.current) return;
        fresh = [...page.messages, ...fresh];
      }
      if (generation !== requestRef.current) return;
      setConversation(thread);
      const oldest = fresh[0];
      setItems((current) => {
        const older = oldest ? current.filter((item) => item.createdAt < oldest.createdAt) : [];
        const freshIds = new Set(fresh.map((item) => item.publicId));
        // Keep arrivals and monotonic read receipts received while this HTTP
        // snapshot was in flight; a stale unread snapshot cannot undo a receipt.
        const currentById = new Map(current.map((item) => [item.publicId, item]));
        const refreshed = fresh.map((item) => ({
          ...item,
          readAt: item.readAt ?? currentById.get(item.publicId)?.readAt ?? null,
        }));
        const arrivals = current.filter(
          (item) => !knownIds.has(item.publicId) && !freshIds.has(item.publicId),
        );
        const next = [
          ...new Map(
            [...older, ...refreshed, ...arrivals].map((item) => [item.publicId, item]),
          ).values(),
        ];
        itemsRef.current = next;
        return next;
      });
      cursorRef.current = page.nextCursor;
      setCursor(page.nextCursor);
      setError(null);
    } catch {
      if (generation === requestRef.current) setError(t.error);
    }
  }, [threadId, t.error]);

  // iOS keeps the layout viewport behind the keyboard. Size only the mobile
  // full-screen thread to its visible viewport, without changing desktop panels.
  const viewportRef = useRef<HTMLDivElement>(null);
  const threadReady = conversation !== null;
  useEffect(() => {
    if (dock || embeddedForEvent || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const resize = () => {
      viewportRef.current?.style.setProperty('--dm-viewport-height', `${viewport.height}px`);
      viewportRef.current?.style.setProperty('--dm-viewport-top', `${viewport.offsetTop}px`);
      if (atBottom.current && scroller.current)
        scroller.current.scrollTop = scroller.current.scrollHeight;
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
    };
  }, [dock, embeddedForEvent, threadReady]);

  useEffect(() => {
    const cancelLoad = () => {
      requestRef.current++;
    };
    void load();
    return cancelLoad;
  }, [load]);

  useEffect(() => {
    if (conversation) onPeerName?.(conversation.peer.displayName);
  }, [conversation, onPeerName]);

  const markVisible = useCallback(async () => {
    const node = scroller.current;
    if (
      !activeRef.current ||
      document.visibilityState === 'hidden' ||
      !document.hasFocus() ||
      !atBottom.current ||
      !node ||
      !node.getClientRects().length ||
      readPending.current
    )
      return;
    const latest = itemsRef.current.filter((item) => !item.mine).at(-1);
    if (!latest || readMarker.current === latest.publicId) return;
    readPending.current = true;
    try {
      await markConversationRead(threadId, latest.publicId);
      readMarker.current = latest.publicId;
    } catch {
      /* Retry on the next visibility, focus, scroll or connection event. */
    } finally {
      readPending.current = false;
      if (
        readMarker.current === latest.publicId &&
        itemsRef.current.filter((item) => !item.mine).at(-1)?.publicId !== latest.publicId
      )
        void markVisible();
    }
  }, [threadId]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    itemsRef.current = items;
    if (scrollRestore.current) {
      node.scrollTop = scrollRestore.current.top + node.scrollHeight - scrollRestore.current.height;
      scrollRestore.current = null;
    } else if (atBottom.current && active) {
      node.scrollTop = node.scrollHeight;
      setNewMessages(false);
    } else if (!atBottom.current) setNewMessages(true);
    void markVisible();
  }, [items, active, markVisible]);

  useEffect(() => {
    const visible = () => {
      if (document.visibilityState !== 'hidden') {
        void load();
        void markVisible();
      }
    };
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('focus', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [load, markVisible]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const stream = acquireRealtimeStream();
    const onCreated = (event: Event) => {
      const payload = (event as MessageEvent).data;
      try {
        const data = JSON.parse(String(payload)) as {
          conversationPublicId?: string;
          message?: DmMessage;
        };
        if (data.conversationPublicId !== threadId || !data.message) return;
        const message = dmMessageSchema.parse(data.message);
        setItems((current) => {
          const next = current.some((item) => item.publicId === message.publicId)
            ? current
            : [...current, message];
          itemsRef.current = next;
          return next;
        });
      } catch {
        void load();
      }
    };
    stream.addEventListener('message.created', onCreated);
    const refresh = (event: Event) => {
      try {
        if (JSON.parse(String((event as MessageEvent).data)).conversationPublicId === threadId)
          void load();
      } catch {
        void load();
      }
    };
    stream.addEventListener('conversation.updated', refresh);
    stream.addEventListener('message.read', (event: Event) => {
      try {
        const data = JSON.parse(String((event as MessageEvent).data));
        if (data.conversationPublicId !== threadId) return;
        const boundary = itemsRef.current.findIndex(
          (item) => item.publicId === data.messagePublicId,
        );
        if (boundary < 0 || typeof data.readAt !== 'string') {
          void load();
          return;
        }
        setItems((current) => {
          const index = current.findIndex((item) => item.publicId === data.messagePublicId);
          const next = current.map((item, position) =>
            item.mine && position <= index && !item.readAt
              ? { ...item, readAt: data.readAt }
              : item,
          );
          itemsRef.current = next;
          return next;
        });
      } catch {
        void load();
      }
    });
    stream.addEventListener('error', () => setConnected(false));
    stream.addEventListener('open', () => {
      setConnected(true);
      void load();
      void markVisible();
    });
    return () => stream.close();
  }, [load, threadId, markVisible]);

  async function loadHistory() {
    if (!cursorRef.current || loadingHistory) return;
    const generation = requestRef.current;
    setLoadingHistory(true);
    try {
      const page = await fetchDmMessages(threadId, cursorRef.current);
      if (generation !== requestRef.current) return;
      const node = scroller.current;
      if (node) scrollRestore.current = { height: node.scrollHeight, top: node.scrollTop };
      atBottom.current = false;
      setItems((current) => [
        ...new Map([...page.messages, ...current].map((item) => [item.publicId, item])).values(),
      ]);
      cursorRef.current = page.nextCursor;
      setCursor(page.nextCursor);
    } catch {
      setError(t.error);
    } finally {
      setLoadingHistory(false);
    }
  }

  function focusComposer() {
    composerRef.current?.focus({ preventScroll: true });
  }

  // Event chats are closed for good once the event ends. Without this the only
  // way to keep talking was hunting the peer's profile for the message button.
  async function continueInDirectChat() {
    if (openingDm || !conversation) return;
    setOpeningDm(true);
    setNotice(null);
    try {
      const direct = await openConversation(conversation.peer.username);
      if (dock) {
        window.location.assign(conversationPath(locale, direct.publicId));
        return;
      }
      setItems([]);
      setCursor(null);
      cursorRef.current = null;
      itemsRef.current = [];
      setConversation(direct);
      // Changing the thread id re-runs the loader, which fetches the DM history.
      setThreadId(direct.publicId);
      setNotice(t.dmOpened);
      focusComposer();
    } catch {
      setNotice(t.dmFailed);
    } finally {
      setOpeningDm(false);
    }
  }

  async function submitMessage() {
    if (!conversation?.canSend || sendingRef.current || !body.trim()) return;
    const left = clientChatCooldownRemaining();
    if (left > 0) {
      setNotice(chatSafetyMessage(locale, 'CHAT_COOLDOWN', left));
      focusComposer();
      return;
    }
    sendingRef.current = true;
    setError(null);
    setNotice(null);
    try {
      const message = await sendDmMessage(threadId, body);
      atBottom.current = true;
      startClientChatCooldown(CHAT_COOLDOWN_SECONDS);
      setItems((current) =>
        current.some((item) => item.publicId === message.publicId)
          ? current
          : [...current, message],
      );
      setBody('');
      void fetchConversation(threadId)
        .then(setConversation)
        .catch(() => undefined);
    } catch (caught) {
      if (caught instanceof ChatApiError) {
        if (caught.code === 'CHAT_COOLDOWN') {
          startClientChatCooldown(caught.retryAfterSeconds ?? CHAT_COOLDOWN_SECONDS);
        }
        setNotice(
          embeddedForEvent && caught.code === 'EVENT_DM_NOT_ALLOWED'
            ? t.eventUnavailable
            : chatSafetyMessage(locale, caught.code, caught.retryAfterSeconds),
        );
        if (embeddedForEvent && caught.code === 'EVENT_DM_NOT_ALLOWED') {
          void fetchConversation(threadId)
            .then(setConversation)
            .catch(() => undefined);
        }
      } else {
        setError(t.error);
      }
    } finally {
      sendingRef.current = false;
      focusComposer();
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submitMessage();
    }
  }

  if (!conversation) {
    return (
      <div
        className={
          dock ? 'messenger-status' : embeddedForEvent ? 'event-chat-thread__loading' : 'ss-page'
        }
      >
        {error ? (
          <p role="alert">
            {error}{' '}
            <button type="button" onClick={() => void load()}>
              {mt.retry}
            </button>
          </p>
        ) : (
          <Panel>
            <RowSkeleton count={6} />
          </Panel>
        )}
      </div>
    );
  }

  // After "continue in direct chat" the panel keeps its event chrome, but the
  // thread is a plain DM: the event read-only banner no longer applies.
  const onEventThread = embeddedForEvent && conversation.context?.type === 'event';
  const reason =
    (onEventThread ? readOnlyMessage : null) ??
    (conversation.cannotSendReason ? t[conversation.cannotSendReason] : null);
  const canReportFromEventChat = onEventThread;

  return (
    <div
      ref={viewportRef}
      className={
        dock
          ? 'dm-thread dm-thread--dock'
          : embeddedForEvent
            ? 'event-chat-thread dm-thread'
            : 'ss-page dm-thread dm-thread--page'
      }
    >
      {dock ? (
        <div className="messenger-peer">
          <UserAvatar
            name={conversation.peer.displayName}
            src={conversation.peer.avatar.avatarUrl}
            size="sm"
          />
          <Link href={publicUserPath(locale, conversation.peer.username)}>
            @{conversation.peer.username}
          </Link>
        </div>
      ) : embeddedForEvent ? (
        <header className="event-chat-thread__head">
          <UserAvatar
            name={conversation.peer.displayName}
            src={conversation.peer.avatar.avatarUrl}
            size="md"
          />
          <div>
            <span>{t.eventTitle}</span>
            <strong>
              <Link href={publicUserPath(locale, conversation.peer.username)}>
                {conversation.peer.displayName}
              </Link>
            </strong>
            <small>
              @{conversation.peer.username} · {eventTitle}
            </small>
          </div>
          {canReportFromEventChat ? (
            <details className="event-chat-actions">
              <summary aria-label={t.actions}>…</summary>
              <div className="event-chat-actions__menu">
                <button
                  type="button"
                  onClick={() => setReportTarget({ kind: 'peer', publicId: threadId })}
                >
                  {t.reportUser}
                </button>
              </div>
            </details>
          ) : null}
        </header>
      ) : (
        <header className="ss-head">
          <div className="ss-head__text">
            <Link className="ss-head__back" href={authPath(locale, 'messages')}>
              {t.back}
            </Link>
            <h1 className="ss-head__title">
              <Link href={publicUserPath(locale, conversation.peer.username)}>
                {conversation.peer.displayName}
              </Link>
            </h1>
            <p className="ss-head__lead">@{conversation.peer.username}</p>
          </div>
          <UserAvatar
            name={conversation.peer.displayName}
            src={conversation.peer.avatar.avatarUrl}
            size="lg"
          />
        </header>
      )}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {!connected ? (
        <p role="status" className="messenger-connection">
          {mt.offline}
        </p>
      ) : null}
      <div
        className="dm-thread__scroll"
        ref={scroller}
        onScroll={() => {
          const node = scroller.current;
          if (!node) return;
          atBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 32;
          if (atBottom.current) {
            setNewMessages(false);
            void markVisible();
          }
        }}
      >
        {cursor ? (
          <button
            type="button"
            className="messenger-more"
            disabled={loadingHistory}
            onClick={() => void loadHistory()}
          >
            {loadingHistory ? mt.loading : mt.history}
          </button>
        ) : null}
        {items.length === 0 ? (
          <EmptyBlock title={embeddedForEvent ? t.eventEmpty : t.empty} />
        ) : (
          <ol className="dm-thread__list">
            {items.map((item) => (
              <li key={item.publicId} className={item.mine ? 'dm-bubble is-mine' : 'dm-bubble'}>
                <p>{item.body}</p>
                <time
                  dateTime={item.createdAt}
                  title={new Intl.DateTimeFormat(locale, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(item.createdAt))}
                >
                  {new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
                    new Date(item.createdAt),
                  )}
                  {item.mine ? ` · ${item.readAt ? mt.read : mt.sent}` : ''}
                </time>
                {canReportFromEventChat && !item.mine ? (
                  <details className="event-chat-actions event-chat-actions--message">
                    <summary aria-label={t.messageActions}>…</summary>
                    <div className="event-chat-actions__menu">
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({ kind: 'message', publicId: item.publicId })
                        }
                      >
                        {t.reportMessage}
                      </button>
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
      {newMessages ? (
        <button
          type="button"
          className="messenger-new"
          onClick={() => {
            atBottom.current = true;
            if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
            setNewMessages(false);
            void markVisible();
          }}
        >
          {mt.newMessages} ↓
        </button>
      ) : null}
      {reason ? <Note>{reason}</Note> : null}
      {embeddedForEvent && conversation.context?.type === 'event' && !conversation.canSend ? (
        <div className="dm-continue">
          <p>{t.eventClosed}</p>
          <button
            type="button"
            className="ss-button ss-button--primary ss-button--sm"
            disabled={openingDm}
            onClick={() => void continueInDirectChat()}
          >
            {openingDm ? mt.loading : t.continueInDm}
          </button>
        </div>
      ) : null}
      {notice ? <p className="dm-composer__notice">{notice}</p> : null}
      {onEventThread && readOnlyMessage ? null : (
        <form
          className="dm-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void submitMessage();
          }}
        >
          <label className="ss-sr-only" htmlFor={composerId}>
            {t.placeholder}
          </label>
          <textarea
            id={composerId}
            ref={composerRef}
            value={body}
            maxLength={2000}
            rows={2}
            disabled={!conversation.canSend}
            placeholder={t.placeholder}
            enterKeyHint="send"
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={onComposerKeyDown}
          />
          <button
            type="button"
            className="ss-button ss-button--primary"
            disabled={!conversation.canSend || remaining > 0 || !body.trim()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void submitMessage()}
          >
            <IconSend size={16} />
            {remaining > 0 ? `${remaining} sn` : t.send}
          </button>
        </form>
      )}
      <ChatRulesHint locale={locale} />
      {canReportFromEventChat && reportTarget ? (
        <ReportDialog
          open
          onOpenChange={(open) => {
            if (!open) setReportTarget(null);
          }}
          locale={locale}
          targetType={reportTarget.kind === 'peer' ? 'user' : 'dm_message'}
          targetPublicId={reportTarget.publicId}
          targetLabel={reportTarget.kind === 'peer' ? t.reportUser : t.reportMessage}
          successMessage={t.reportSuccess}
          onSubmitReport={(input) =>
            reportTarget.kind === 'peer'
              ? createEventConversationPeerReport(threadId, input)
              : createEventConversationMessageReport(threadId, reportTarget.publicId, input)
          }
        />
      ) : null}
    </div>
  );
}
