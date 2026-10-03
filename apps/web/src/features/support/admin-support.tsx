'use client';

import {
  broadcastInputSchema,
  broadcastSchema,
  broadcastsResponseSchema,
  type Broadcast,
} from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
} from '../../components/ui';
import { formatDate } from '../../components/format';
import { getMessages, type Locale } from '../locale';
import { supportRequest } from './support-api';
import { supportCopy } from './support-copy';
import { ContactTickets } from './contact-tickets';
import styles from './support.module.css';

export function AdminBroadcasts({ locale }: { locale: Locale }) {
  const t = supportCopy[locale];
  const messages = getMessages(locale);
  const [history, setHistory] = useState<Broadcast[] | null>(null);
  const [count, setCount] = useState(0);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [sent, setSent] = useState<number | null>(null);
  const attempt = useRef<{ key: string; subject: string; body: string } | null>(null);
  const refresh = useCallback(async () => {
    setLoadError('');
    try {
      const result = broadcastsResponseSchema.parse(
        await supportRequest('support/admin/broadcasts'),
      );
      setHistory(result.broadcasts);
      setCount(result.audienceCount);
    } catch {
      // Gönderim geçmişi okunamazsa form kalıcı olarak kilitli kalmamalı;
      // hata ayrı gösterilir ve yeniden deneme yolu sunulur.
      setLoadError(t.historyLoadError);
    }
  }, [t.historyLoadError]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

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
        <PanelHead title={t.broadcast} description={t.broadcastLead} />
        <PanelBody>
          <p className={styles.audience}>
            {t.audience}: {count}
          </p>
          <form className={styles.form} onSubmit={(e) => void submit(e)}>
            <fieldset disabled={busy}>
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
            <InlineAlert tone="success">
              {t.sent} {sent}
            </InlineAlert>
          ) : null}
          {error ? <InlineAlert>{error}</InlineAlert> : null}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHead title={t.history} />
        {loadError ? (
          <PanelBody>
            <ErrorBlock
              title={loadError}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void refresh()} />}
            />
          </PanelBody>
        ) : history === null ? (
          <PanelBody>
            <p className={styles.muted}>{t.loading}</p>
          </PanelBody>
        ) : !history.length ? (
          <PanelBody>
            <EmptyBlock title={t.empty} />
          </PanelBody>
        ) : (
          history.map((item) => (
            <PanelBody key={item.publicId}>
              <h3 className="ss-row__title">{item.subject}</h3>
              <p className="ss-row__meta">
                {formatDate(item.createdAt, locale)} · {item.recipientCount}
              </p>
              <p className={styles.body}>{item.body}</p>
            </PanelBody>
          ))
        )}
      </Panel>
    </div>
  );
}

export function AdminContactTickets({ locale }: { locale: Locale }) {
  const t = supportCopy[locale];
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.tickets}</h1>
          <p className="ss-head__lead">{t.ticketsLead}</p>
        </div>
      </header>
      <ContactTickets locale={locale} admin />
    </div>
  );
}
