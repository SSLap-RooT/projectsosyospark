'use client';

import {
  contactThreadSchema,
  contactTicketsResponseSchema,
  type ContactThread,
  type ContactTicket,
} from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { formatDateTime } from '../../components/format';
import {
  EmptyBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  StatusTag,
} from '../../components/ui';
import type { Locale } from '../locale';
import { SupportApiError, supportRequest } from './support-api';
import { supportCopy } from './support-copy';
import { ticketCopy } from './ticket-copy';
import styles from './support.module.css';

export function ContactTickets({
  locale,
  admin = false,
  initialId = null,
  revision = 0,
}: {
  locale: Locale;
  admin?: boolean;
  initialId?: string | null;
  revision?: number;
}) {
  const t = supportCopy[locale];
  const c = ticketCopy[locale];
  const base = admin ? 'support/admin/tickets' : 'support/tickets';
  const [tickets, setTickets] = useState<ContactTicket[]>([]);
  const [selected, setSelected] = useState<string | null>(initialId);
  const [status, setStatus] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const refresh = useCallback(
    async (next?: string) => {
      const id = ++requestId.current;
      setBusy(true);
      setError('');
      const query = new URLSearchParams();
      if (status) query.set('status', status);
      if (next) query.set('cursor', next);
      try {
        const result = contactTicketsResponseSchema.parse(await supportRequest(`${base}?${query}`));
        if (id !== requestId.current) return;
        setTickets((prev) => (next ? [...prev, ...result.tickets] : result.tickets));
        setCursor(result.nextCursor);
      } catch {
        if (id === requestId.current) setError(t.ticketsLoadError);
      } finally {
        if (id === requestId.current) setBusy(false);
      }
    },
    [base, status, t.ticketsLoadError],
  );
  useEffect(() => {
    void refresh();
    return () => {
      requestId.current++;
    };
  }, [refresh, revision]);
  useEffect(() => {
    setSelected(initialId);
  }, [initialId, revision]);
  return (
    <section id="tickets" className={styles.stack}>
      {!admin ? <h2>{c.mine}</h2> : null}
      {selected ? (
        <TicketConversation
          key={selected}
          publicId={selected}
          locale={locale}
          admin={admin}
          onBack={() => {
            setSelected(null);
            void refresh();
          }}
        />
      ) : (
        <>
          <div className={`${styles.form} ${styles.row}`}>
            <label>
              {c.filter}
              <select value={status} disabled={busy} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{c.all}</option>
                <option value="open">{t.open}</option>
                <option value="resolved">{t.resolved}</option>
              </select>
            </label>
            <button
              className="ss-button ss-button--secondary"
              disabled={busy}
              onClick={() => void refresh()}
            >
              {c.refresh}
            </button>
          </div>
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          {busy ? <p role="status">{t.loading}</p> : null}
          {!busy && !error && !tickets.length ? <EmptyBlock title={t.empty} /> : null}
          {tickets.map((ticket) => (
            <Panel key={ticket.publicId}>
              <PanelBody>
                <div className={styles.row}>
                  <StatusTag tone={ticket.resolved ? 'success' : 'warning'}>
                    {ticket.resolved ? t.resolved : t.open}
                  </StatusTag>
                  <span className={styles.muted}>
                    {t.topics[ticket.topic]} · {formatDateTime(ticket.createdAt, locale)}
                  </span>
                </div>
                <h3>{ticket.subject}</h3>
                {admin ? <p>{ticket.requesterName || c.member}</p> : null}
                <p className={styles.preview}>{ticket.body}</p>
                <button
                  className="ss-button ss-button--secondary"
                  onClick={() => setSelected(ticket.publicId)}
                >
                  {c.open}
                </button>
              </PanelBody>
            </Panel>
          ))}
          {cursor ? (
            <button
              className="ss-button ss-button--secondary"
              disabled={busy}
              onClick={() => void refresh(cursor)}
            >
              {c.more}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

function TicketConversation({
  publicId,
  locale,
  admin,
  onBack,
}: {
  publicId: string;
  locale: Locale;
  admin: boolean;
  onBack: () => void;
}) {
  const t = supportCopy[locale];
  const c = ticketCopy[locale];
  const base = `${admin ? 'support/admin/tickets' : 'support/tickets'}/${publicId}`;
  const [thread, setThread] = useState<ContactThread | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshId = useRef(0);
  const mounted = useRef(false);
  const mutating = useRef(false);
  const attempt = useRef<{ key: string; body: string } | null>(null);
  const refresh = useCallback(async () => {
    const id = ++refreshId.current;
    setRefreshing(true);
    try {
      const result = contactThreadSchema.parse(await supportRequest(base));
      if (id === refreshId.current) setThread(result);
    } catch {
      if (id === refreshId.current) setError(t.ticketsLoadError);
    } finally {
      if (id === refreshId.current) setRefreshing(false);
    }
  }, [base, t.ticketsLoadError]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      refreshId.current++;
    };
  }, [refresh]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mutating.current || busy || refreshing || !body.trim()) return;
    mutating.current = true;
    setBusy(true);
    setError('');
    setSent(false);
    if (attempt.current?.body !== body.trim())
      attempt.current = { key: crypto.randomUUID(), body: body.trim() };
    try {
      await supportRequest(`${base}/replies`, {
        body: attempt.current.body,
        idempotencyKey: attempt.current.key,
      });
      if (!mounted.current) return;
      setBody('');
      attempt.current = null;
      setSent(true);
      await refresh();
    } catch (err) {
      if (!mounted.current) return;
      setError(
        err instanceof SupportApiError && err.code === 'CONTACT_CLOSED'
          ? c.closed
          : err instanceof SupportApiError && err.status === 429
            ? t.rateLimit
            : t.error,
      );
    } finally {
      mutating.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function resolve() {
    if (mutating.current || busy || refreshing || !thread) return;
    mutating.current = true;
    setBusy(true);
    setError('');
    try {
      await supportRequest(base, { resolved: !thread.ticket.resolved }, 'PATCH');
      if (mounted.current) await refresh();
    } catch {
      if (mounted.current) setError(t.error);
    } finally {
      mutating.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <button className="ss-button ss-button--secondary" disabled={busy} onClick={onBack}>
          {c.back}
        </button>
        <button
          className="ss-button ss-button--ghost"
          disabled={busy || refreshing}
          onClick={() => {
            setError('');
            void refresh();
          }}
        >
          {c.refresh}
        </button>
      </div>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {sent ? <p role="status">{c.sent}</p> : null}
      {!thread && !error ? <p role="status">{t.loading}</p> : null}
      {thread ? (
        <>
          <Panel>
            <PanelHead title={thread.ticket.subject} description={t.topics[thread.ticket.topic]} />
            <PanelBody>
              <div className={styles.row}>
                <StatusTag tone={thread.ticket.resolved ? 'success' : 'warning'}>
                  {thread.ticket.resolved ? t.resolved : t.open}
                </StatusTag>
                {admin ? (
                  <button
                    className="ss-button ss-button--secondary"
                    disabled={busy || refreshing}
                    onClick={() => void resolve()}
                  >
                    {thread.ticket.resolved ? t.reopen : t.resolve}
                  </button>
                ) : null}
              </div>
              {!admin && locale === 'tr' ? (
                <p>
                  Destek talebi ·{' '}
                  {thread.ticket.resolved
                    ? 'İşlem tamamlandı.'
                    : thread.replies[thread.replies.length - 1]?.fromAdmin
                      ? 'Destek ekibi yanıtladı. Gerekiyorsa ek bilgi gönder.'
                      : 'Destek ekibinin yanıtı bekleniyor.'}
                </p>
              ) : null}
              <ol className={styles.thread}>
                <li>
                  <strong>{thread.ticket.requesterName || c.member}</strong>
                  <time>{formatDateTime(thread.ticket.createdAt, locale)}</time>
                  <p className={styles.body}>{thread.ticket.body}</p>
                </li>
                {thread.replies.map((reply) => (
                  <li
                    key={reply.publicId}
                    className={reply.fromAdmin ? styles.staffReply : undefined}
                  >
                    <strong>
                      {reply.fromAdmin ? c.admin : thread.ticket.requesterName || c.member}
                    </strong>
                    <time>{formatDateTime(reply.createdAt, locale)}</time>
                    <p className={styles.body}>{reply.body}</p>
                  </li>
                ))}
              </ol>
              {thread.ticket.resolved ? (
                <p>{c.closed}</p>
              ) : (
                <form className={styles.form} onSubmit={(e) => void submit(e)}>
                  <fieldset disabled={busy || refreshing}>
                    <label>
                      {c.reply}
                      <textarea
                        required
                        maxLength={8000}
                        rows={5}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                      />
                    </label>
                    <button className="ss-button ss-button--primary" disabled={!body.trim()}>
                      {busy ? t.sending : c.replySend}
                    </button>
                  </fieldset>
                </form>
              )}
            </PanelBody>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
