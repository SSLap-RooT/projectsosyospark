'use client';

import { helpPath } from '../support/support-copy';
import { ticketCopy } from '../support/ticket-copy';

import type { SystemMessage } from '@sosyospark/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatDate } from '../../components/format';
import { IconInbox } from '../../components/icons';
import {
  EmptyBlock,
  InlineAlert,
  Panel,
  PanelBody,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { messagesTabPath, systemMessagePath } from '../auth/routes';
import type { Locale } from '../locale';
import { useOperatorLinkContext } from '../operator/operator-links';
import { operatorSectionPath, operatorSystemMessagePath } from '../operator/operator-routes';
import {
  archiveSystemMessage,
  fetchSystemMessage,
  fetchSystemMessages,
  markSystemMessageRead,
} from './system-messages-api';

const copy = {
  tr: {
    title: 'Mesajlar',
    lead: 'SosyoSpark tarafından gönderilen kalıcı sistem mesajları. Yanıtlanamaz.',
    inbox: 'Gelen Kutusu',
    empty: 'Gelen kutunuz boş.',
    from: 'Gönderen',
    system: 'SosyoSpark / Sistem',
    archive: 'Arşivle',
    unread: 'Okunmamış',
    read: 'Okundu',
    notFound: 'Bu mesaj bulunamadı veya size ait değil.',
    oneWay: 'Sistem mesajları yanıtlanamaz.',
    error: 'Mesajlar yüklenemedi.',
  },
  en: {
    title: 'Messages',
    lead: 'Longer, durable messages from SosyoSpark. Replies are not available.',
    inbox: 'Inbox',
    empty: 'Your inbox is empty.',
    from: 'From',
    system: 'SosyoSpark / System',
    archive: 'Archive',
    unread: 'Unread',
    read: 'Read',
    notFound: 'This message was not found or is not addressed to you.',
    oneWay: 'System messages cannot be replied to.',
    error: 'Messages could not be loaded.',
  },
  de: {
    title: 'Nachrichten',
    lead: 'Längere, dauerhafte Nachrichten von SosyoSpark. Antworten sind nicht möglich.',
    inbox: 'Posteingang',
    empty: 'Der Posteingang ist leer.',
    from: 'Von',
    system: 'SosyoSpark / System',
    archive: 'Archivieren',
    unread: 'Ungelesen',
    read: 'Gelesen',
    notFound: 'Diese Nachricht wurde nicht gefunden oder gehört nicht zu Ihrem Posteingang.',
    oneWay: 'Systemnachrichten können nicht beantwortet werden.',
    error: 'Nachrichten konnten nicht geladen werden.',
  },
} as const;

export function SystemMessageListPage({
  locale,
  embedded = false,
}: {
  locale: Locale;
  embedded?: boolean;
}) {
  const t = copy[locale];
  const panel = useOperatorLinkContext();
  const [messages, setMessages] = useState<SystemMessage[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await fetchSystemMessages();
      setMessages(result.messages);
      setUnreadCount(result.unreadCount);
    } catch {
      setError(t.error);
      setMessages([]);
    }
  }, [t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const body = (
    <>
      {!embedded ? (
        <header className="ss-head">
          <div className="ss-head__text">
            <h1 className="ss-head__title">{t.title}</h1>
            <p className="ss-head__lead">{t.lead}</p>
          </div>
          {unreadCount > 0 ? (
            <StatusTag tone="info">
              {unreadCount} {t.unread}
            </StatusTag>
          ) : null}
        </header>
      ) : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {messages === null ? (
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      ) : messages.length === 0 ? (
        <EmptyBlock title={t.empty} icon={<IconInbox size={28} />} />
      ) : (
        <Panel>
          <ul className="message-list">
            {messages.map((message) => (
              <li key={message.publicId}>
                <Link
                  className={message.readAt ? 'message-row' : 'message-row is-unread'}
                  href={
                    panel
                      ? operatorSystemMessagePath(panel.locale, panel.kind, message.publicId)
                      : systemMessagePath(locale, message.publicId)
                  }
                >
                  <span className="message-row__icon">
                    <IconInbox size={18} />
                  </span>
                  <span className="message-row__body">
                    <strong>{message.subject}</strong>
                    <span>{message.preview}</span>
                  </span>
                  <time>{formatDate(message.createdAt, locale)}</time>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
  return embedded ? body : <div className="ss-page">{body}</div>;
}

export function SystemMessageDetailPage({
  locale,
  publicId,
}: {
  locale: Locale;
  publicId: string;
}) {
  const t = copy[locale];
  const router = useRouter();
  const panel = useOperatorLinkContext();
  const inboxHref = panel
    ? operatorSectionPath(panel.locale, panel.kind, 'messages')
    : messagesTabPath(locale, 'system');
  const [message, setMessage] = useState<SystemMessage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMessage(null);
    setError(null);
    void fetchSystemMessage(publicId)
      .then(async (item) => {
        if (cancelled) return;
        setMessage(item);
        if (!item.readAt) {
          await markSystemMessageRead(publicId).catch(() => undefined);
          if (cancelled) return;
          setMessage({ ...item, readAt: item.readAt ?? new Date().toISOString() });
        }
      })
      .catch(() => {
        if (!cancelled) setError(t.notFound);
      });
    return () => {
      cancelled = true;
    };
  }, [publicId, t.notFound]);

  if (error) {
    return (
      <div className="ss-page">
        <header className="ss-head">
          <div className="ss-head__text">
            <Link className="ss-head__back" href={inboxHref}>
              {t.inbox}
            </Link>
            <h1 className="ss-head__title">{t.title}</h1>
          </div>
        </header>
        <InlineAlert>{error}</InlineAlert>
      </div>
    );
  }

  if (!message) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </div>
    );
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={inboxHref}>
            {t.inbox}
          </Link>
          <h1 className="ss-head__title">{message.subject}</h1>
          <p className="ss-head__lead">
            {t.from}: {message.senderLabel || t.system} · {formatDate(message.createdAt, locale)}
          </p>
        </div>
        <StatusTag tone={message.readAt ? 'neutral' : 'info'}>
          {message.readAt ? t.read : t.unread}
        </StatusTag>
      </header>
      <Panel>
        <PanelBody>
          <div className="message-detail">{message.body}</div>
          <p className="message-detail__note">{t.oneWay}</p>
          <div className="message-detail__actions">
            {message.ctaPath && message.ctaLabel ? (
              <Link
                className="ss-button ss-button--primary ss-button--sm"
                href={
                  message.entityType === 'contact_ticket' && message.entityPublicId
                    ? `${helpPath(locale)}?ticket=${message.entityPublicId}#tickets`
                    : message.ctaPath
                }
              >
                {message.entityType === 'contact_ticket'
                  ? ticketCopy[locale].open
                  : message.ctaLabel}
              </Link>
            ) : null}
            <button
              type="button"
              className="ss-button ss-button--secondary ss-button--sm"
              onClick={() => {
                void archiveSystemMessage(publicId).then(() => {
                  router.push(inboxHref);
                });
              }}
            >
              {t.archive}
            </button>
          </div>
        </PanelBody>
      </Panel>
    </div>
  );
}
