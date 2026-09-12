'use client';

import type { DmConversation, DmMessage } from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { formatRelative } from '../../components/format';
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
import { authPath, publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import {
  createEventConversationMessageReport,
  createEventConversationPeerReport,
} from '../moderation/moderation-api';
import { ReportDialog } from '../moderation/report-dialog';
import { fetchConversation, fetchDmMessages, markConversationRead, sendDmMessage } from './dm-api';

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
    eventUnavailable: 'Du kannst in diesem Veranstaltungs-Chat keine neuen Nachrichten mehr senden.',
    actions: 'Chat-Aktionen',
    messageActions: 'Nachrichtenaktionen',
    reportUser: 'Benutzer melden',
    reportMessage: 'Nachricht melden',
    reportSuccess: 'Deine Meldung wird geprüft.',
  },
} as const;

export function DirectThreadPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  return <DmThread locale={locale} publicId={publicId} />;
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
      locale={locale}
      publicId={publicId}
      eventTitle={eventTitle}
      readOnlyMessage={readOnlyMessage ?? null}
    />
  );
}

function DmThread({
  locale,
  publicId,
  eventTitle,
  readOnlyMessage,
}: {
  locale: Locale;
  publicId: string;
  eventTitle?: string;
  readOnlyMessage?: string | null;
}) {
  const t = copy[locale];
  const embeddedForEvent = Boolean(eventTitle);
  const [conversation, setConversation] = useState<DmConversation | null>(null);
  const [items, setItems] = useState<DmMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const remaining = useChatCooldownRemaining();
  const scroller = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const sendingRef = useRef(false);
  const [reportTarget, setReportTarget] = useState<
    { kind: 'peer' | 'message'; publicId: string } | null
  >(null);

  const load = useCallback(async () => {
    try {
      const [thread, page] = await Promise.all([
        fetchConversation(publicId),
        fetchDmMessages(publicId),
      ]);
      setConversation(thread);
      setItems(page.messages);
      await markConversationRead(publicId).catch(() => undefined);
    } catch {
      setError(t.error);
    }
  }, [publicId, t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const node = scroller.current;
    if (!node || typeof node.scrollTo !== 'function') return;
    node.scrollTo({ top: node.scrollHeight });
  }, [items.length]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const stream = new EventSource('/api/v1/realtime/stream', { withCredentials: true });
    const onCreated = (event: Event) => {
      const payload = (event as MessageEvent).data;
      try {
        const data = JSON.parse(String(payload)) as {
          conversationPublicId?: string;
          message?: DmMessage;
        };
        if (data.conversationPublicId !== publicId || !data.message) return;
        setItems((current) =>
          current.some((item) => item.publicId === data.message!.publicId)
            ? current
            : [...current, data.message!],
        );
        void markConversationRead(publicId).catch(() => undefined);
      } catch {
        void load();
      }
    };
    stream.addEventListener('message.created', onCreated);
    stream.addEventListener('conversation.updated', () => void load());
    return () => stream.close();
  }, [load, publicId]);

  function focusComposer() {
    composerRef.current?.focus({ preventScroll: true });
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
      const message = await sendDmMessage(publicId, body);
      startClientChatCooldown(CHAT_COOLDOWN_SECONDS);
      setItems((current) =>
        current.some((item) => item.publicId === message.publicId)
          ? current
          : [...current, message],
      );
      setBody('');
      const next = await fetchConversation(publicId);
      setConversation(next);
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
          void fetchConversation(publicId).then(setConversation).catch(() => undefined);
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
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitMessage();
    }
  }

  if (!conversation) {
    return (
      <div className={embeddedForEvent ? 'event-chat-thread__loading' : 'ss-page'}>
        <Panel>
          <RowSkeleton count={6} />
        </Panel>
      </div>
    );
  }

  const reason =
    readOnlyMessage ??
    (conversation.cannotSendReason ? t[conversation.cannotSendReason] : null);
  const canReportFromEventChat = embeddedForEvent && conversation.context?.type === 'event';

  return (
    <div className={embeddedForEvent ? 'event-chat-thread dm-thread' : 'ss-page dm-thread'}>
      {embeddedForEvent ? (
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
                  onClick={() => setReportTarget({ kind: 'peer', publicId })}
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
      <div className="dm-thread__scroll" ref={scroller}>
        {items.length === 0 ? (
          <EmptyBlock title={embeddedForEvent ? t.eventEmpty : t.empty} />
        ) : (
          <ol className="dm-thread__list">
            {items.map((item) => (
              <li key={item.publicId} className={item.mine ? 'dm-bubble is-mine' : 'dm-bubble'}>
                <p>{item.body}</p>
                <time>{formatRelative(item.createdAt, locale)}</time>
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
      {reason ? <Note>{reason}</Note> : null}
      {notice ? <p className="dm-composer__notice">{notice}</p> : null}
      {readOnlyMessage ? null : (
        <form
          className="dm-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void submitMessage();
          }}
        >
          <label className="ss-sr-only" htmlFor="dm-body">
            {t.placeholder}
          </label>
          <textarea
            id="dm-body"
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
              ? createEventConversationPeerReport(publicId, input)
              : createEventConversationMessageReport(publicId, reportTarget.publicId, input)
          }
        />
      ) : null}
    </div>
  );
}
