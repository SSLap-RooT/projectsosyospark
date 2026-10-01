'use client';

import {
  broadcastInputSchema,
  broadcastSchema,
  broadcastsResponseSchema,
  contactTicketsResponseSchema,
  type Broadcast,
  type ContactTicket,
} from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { InlineAlert, Panel, PanelBody, PanelHead, StatusTag } from '../../components/ui';
import { formatDate } from '../../components/format';
import type { Locale } from '../locale';
import { supportRequest } from './support-api';
import { supportCopy } from './support-copy';
import styles from './support.module.css';

export function AdminBroadcasts({ locale }: { locale: Locale }) {
  const t = supportCopy[locale];
  const [history, setHistory] = useState<Broadcast[] | null>(null);
  const [count, setCount] = useState(0);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<number | null>(null);
  const attempt = useRef<{ key: string; subject: string; body: string } | null>(null);
  const refresh = useCallback(async () => {
    const result = broadcastsResponseSchema.parse(await supportRequest('support/admin/broadcasts'));
    setHistory(result.broadcasts);
    setCount(result.audienceCount);
  }, []);
  useEffect(() => {
    void refresh().catch(() => setError(t.error));
  }, [refresh, t.error]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !confirmed) return;
    const previous = attempt.current;
    if (!previous || previous.subject !== subject.trim() || previous.body !== body.trim())
      attempt.current = { key: crypto.randomUUID(), subject: subject.trim(), body: body.trim() };
    const input = broadcastInputSchema.safeParse({
      subject,
      body,
      confirmed,
      idempotencyKey: attempt.current!.key,
    });
    if (!input.success) {
      setError(t.error);
      return;
    }
    setBusy(true);
    setError('');
    setSent(null);
    try {
      const result = broadcastSchema.parse(
        await supportRequest('support/admin/broadcasts', input.data),
      );
      setSent(result.recipientCount);
      setSubject('');
      setBody('');
      setConfirmed(false);
      attempt.current = null;
      await refresh();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.stack}>
      <Panel>
        <PanelBody>
          <h2>{t.broadcast}</h2>
          <p>{t.broadcastLead}</p>
          <p>
            {t.audience}: {count}
          </p>
          <form className={styles.form} onSubmit={(e) => void submit(e)}>
            <fieldset disabled={busy || history === null}>
              <label>
                {t.subject}
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </label>
              <label>
                {t.body}
                <textarea
                  required
                  minLength={3}
                  maxLength={8000}
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </label>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                {t.confirm}
              </label>
              <button type="submit" className="ss-button ss-button--primary" disabled={!confirmed}>
                {busy ? t.sending : t.send}
              </button>
            </fieldset>
          </form>
          {sent !== null ? (
            <p role="status">
              {t.sent} {sent}
            </p>
          ) : null}
          {error ? <InlineAlert>{error}</InlineAlert> : null}
        </PanelBody>
      </Panel>
      <h2>{t.history}</h2>
      {history === null ? (
        <p>{t.loading}</p>
      ) : !history.length ? (
        <p>{t.empty}</p>
      ) : (
        history.map((item) => (
          <Panel key={item.publicId}>
            <PanelBody>
              <h3>{item.subject}</h3>
              <p>
                {formatDate(item.createdAt, locale)} · {item.recipientCount}
              </p>
              <p className={styles.body}>{item.body}</p>
            </PanelBody>
          </Panel>
        ))
      )}
    </div>
  );
}

export function AdminContactTickets({ locale }: { locale: Locale }) {
  const t = supportCopy[locale];
  const [tickets, setTickets] = useState<ContactTicket[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setTickets(
      contactTicketsResponseSchema.parse(await supportRequest('support/admin/tickets')).tickets,
    );
  }, []);
  useEffect(() => {
    void refresh().catch(() => setError(t.error));
  }, [refresh, t.error]);
  async function resolve(ticket: ContactTicket) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await supportRequest(
        `support/admin/tickets/${ticket.publicId}`,
        { resolved: !ticket.resolved },
        'PATCH',
      );
      await refresh();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`ss-page ${styles.stack}`}>
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.tickets}</h1>
          <p className="ss-head__lead">
            {locale === 'tr'
              ? 'Kullanıcılar tarafından iletilen iletişim ve destek taleplerini inceleyin.'
              : t.lead}
          </p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {tickets === null ? (
        <p>{t.loading}</p>
      ) : !tickets.length ? (
        <p>{t.empty}</p>
      ) : (
        tickets.map((ticket) => (
          <Panel key={ticket.publicId}>
            <PanelHead
              title={ticket.subject}
              description={`${t.topics[ticket.topic] ?? ticket.topic} · ${formatDate(
                ticket.createdAt,
                locale,
              )}`}
            />
            <PanelBody>
              <div className="ss-row__aside" style={{ marginBottom: 'var(--space-sm)' }}>
                <StatusTag tone={ticket.resolved ? 'success' : 'warning'}>
                  {ticket.resolved ? t.resolved : t.open}
                </StatusTag>
              </div>
              <p>
                <strong>{t.email}:</strong> {ticket.email}
              </p>
              <p className={styles.body}>{ticket.body}</p>
              <button
                className="ss-button ss-button--secondary ss-button--sm"
                disabled={busy}
                onClick={() => void resolve(ticket)}
              >
                {ticket.resolved ? t.reopen : t.resolve}
              </button>
            </PanelBody>
          </Panel>
        ))
      )}
    </div>
  );
}
