'use client';

import {
  contactCreatedSchema,
  contactRequestSchema,
  type ContactRequest,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { InlineAlert } from '../../components/ui';
import { fetchClientSession } from '../auth/client-session';
import { authPath } from '../auth/routes';
import type { Locale } from '../locale';
import { supportCopy } from './support-copy';
import { SupportApiError, supportRequest } from './support-api';
import { ContactTickets } from './contact-tickets';
import { ticketCopy } from './ticket-copy';
import styles from './support.module.css';

export function HelpContent({ locale }: { locale: Locale }) {
  const t = supportCopy[locale];
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [topic, setTopic] = useState<ContactRequest['topic']>('support');
  const [revision, setRevision] = useState(0);
  const [initialId, setInitialId] = useState<string | null>(null);
  const c = ticketCopy[locale];
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  useEffect(() => {
    let active = true;
    if (new URLSearchParams(window.location.search).get('topic') === 'advertising')
      setTopic('advertising');
    setInitialId(new URLSearchParams(window.location.search).get('ticket'));
    void fetchClientSession()
      .then((session) => {
        if (!active) return;
        setAuthenticated(session.authenticated);
      })
      .catch(() => {
        if (active) {
          setAuthenticated(false);
          setError(t.error);
        }
      });
    return () => {
      active = false;
    };
  }, [t.error]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setSuccess(false);
    const parsed = contactRequestSchema.safeParse({ topic, subject, body });
    if (!parsed.success) {
      setError(t.error);
      return;
    }
    setBusy(true);
    try {
      const result = contactCreatedSchema.parse(
        await supportRequest('support/contact', parsed.data),
      );
      setInitialId(result.publicId);
      document.getElementById('tickets')?.scrollIntoView?.({ block: 'start' });
      setSuccess(true);
      setRevision((value) => value + 1);
      setSubject('');
      setBody('');
    } catch (err) {
      setError(err instanceof SupportApiError && err.status === 429 ? t.rateLimit : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${styles.stack} ${styles.help}`}>
      <nav className={styles.links} aria-label={t.help}>
        <a href="#rules">{t.rules}</a>
        <a href="#how">{t.how}</a>
        <a href="#contact">{c.new}</a>
        {authenticated ? <a href="#tickets">{c.mine}</a> : null}
      </nav>
      {authenticated ? (
        <ContactTickets locale={locale} initialId={initialId} revision={revision} />
      ) : null}
      {locale === 'tr' ? (
        <section>
          <h2>Hangi işlemi yapmak istiyorsun?</h2>
          <p>
            <a href="#contact">Bir işlem çalışmadı</a> · Sorunu ve ne zaman olduğunu yaz.
          </p>
          <p>
            Bir içeriği bildirmek için içeriğin menüsünden Bildir’i seç.{' '}
            {authenticated ? (
              <Link href={authPath(locale, 'myReports')}>Bildirimlerimi takip et</Link>
            ) : null}
          </p>
          {authenticated ? (
            <Link href={authPath(locale, 'myAppeals')}>Hakkımdaki karara itiraz ediyorum</Link>
          ) : null}
        </section>
      ) : null}
      <section id="rules">
        <h2>{t.rules}</h2>
        <ul>
          {t.ruleItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <section id="how">
        <h2>{t.how}</h2>
        <ol>
          {t.howItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </section>
      <section id="contact">
        <h2>{c.new}</h2>
        <p>{c.lead}</p>
        <p>{t.privacy}</p>
        {authenticated === null ? (
          <p role="status">{t.loading}</p>
        ) : !authenticated ? (
          <Link className="ss-button ss-button--primary" href={authPath(locale, 'login')}>
            {t.login}
          </Link>
        ) : (
          <form className={styles.form} onSubmit={(event) => void submit(event)}>
            <fieldset disabled={busy}>
              <label>
                {t.topic}
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as ContactRequest['topic'])}
                >
                  {Object.entries(t.topics).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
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
                  minLength={10}
                  maxLength={8000}
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </label>
              <button className="ss-button ss-button--primary" type="submit">
                {busy ? t.sending : t.send}
              </button>
            </fieldset>
          </form>
        )}
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        {success ? <p role="status">{c.success}</p> : null}
      </section>
    </div>
  );
}
