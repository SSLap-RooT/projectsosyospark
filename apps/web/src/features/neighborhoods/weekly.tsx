'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { postPath } from '../auth/routes';
import type { Locale } from '../locale';
import { GuestActionProvider, GuestLink } from '../public/guest-login-dialog';
import { api, tr } from './shared';
import { useNeighborhoodData } from './hook';
import styles from './surface.module.css';
const heading = (l: Locale) =>
  tr(l, 'İlçenin haftalık sorusu', 'District question of the week', 'Wochenfrage des Bezirks');
export function WeeklyStrip({ locale: l }: { locale: Locale }) {
  const q = useNeighborhoodData<WeeklyQuestion[]>('neighborhood/weekly').value?.[0];
  return q ? (
    <Link href={postPath(l, q.id)} className={styles.week}>
      <strong>{heading(l)}</strong>
      <span>{q.question}</span> ›
    </Link>
  ) : null;
}
export function PublicWeekly({ locale: l }: { locale: Locale }) {
  const { value } = useNeighborhoodData<WeeklyQuestion[]>('public/weekly-questions');
  const [selected, setSelected] = useState('');
  const q = value?.find((x) => x.id === selected) ?? value?.[0];
  if (!q) return null;
  return (
    <section className="home-section">
      <h2 className="home-section__title">{heading(l)}</h2>
      {(value?.length ?? 0) > 1 ? (
        <select
          aria-label={tr(l, 'İlçe', 'District', 'Bezirk')}
          className="ss-control"
          value={q.id}
          onChange={(e) => setSelected(e.target.value)}
        >
          {value?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.district}
            </option>
          ))}
        </select>
      ) : null}
      <article className="post">
        <div className={styles.body}>
          <small>{q.district}</small>
          <GuestActionProvider locale={l} returnPath={postPath(l, q.id)}>
            <div className="poll">
              <p className="poll__question">{q.question}</p>
              {q.options.map((o) => (
                <GuestLink key={o} className="poll__option">
                  <span className="poll__label">{o}</span>
                </GuestLink>
              ))}
            </div>
          </GuestActionProvider>
        </div>
      </article>
    </section>
  );
}
export function WeeklyEditor({ locale: l }: { locale: Locale }) {
  const districts = useNeighborhoodData<{ id: string; name: string }[]>(
    'admin/neighborhood/districts',
  );
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [id, setId] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setId('');
    setMessage('');
    try {
      const r = await api<{ id: string }>('admin/neighborhood/weekly', {
        districtId: f.get('district'),
        question: f.get('question'),
        options: String(f.get('options'))
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
      });
      setId(r.id);
      form.reset();
    } catch (error) {
      setMessage(
        error instanceof Error && error.message === '409'
          ? tr(
              l,
              'Bu hafta bu ilçede bir soru zaten yayımlanmış.',
              'This district already has a question this week.',
              'Für diese Woche wurde bereits eine Frage veröffentlicht.',
            )
          : tr(
              l,
              'Soruyu ve 2–6 farklı seçeneği kontrol et.',
              'Check the question and 2–6 distinct choices.',
              'Bitte Frage und 2–6 verschiedene Optionen prüfen.',
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rail-card">
      <div className="rail-card__head">
        <h2>{heading(l)}</h2>
      </div>
      <form className={styles.body + ' ' + styles.form} onSubmit={submit}>
        <label>
          {tr(l, 'İlçe', 'District', 'Bezirk')}
          <select name="district" required className="ss-control" defaultValue="">
            <option value="">—</option>
            {districts.value?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr(l, 'Bu haftanın sorusu', 'Question for this week', 'Frage dieser Woche')}
          <input className="ss-control" required minLength={5} maxLength={240} name="question" />
        </label>
        <label>
          {tr(
            l,
            'Seçenekler (her satıra bir tane)',
            'Choices (one per line)',
            'Optionen (eine pro Zeile)',
          )}
          <textarea name="options" className="ss-control" required />
        </label>
        <small>
          {tr(
            l,
            'Soru herkese açık yayımlanır. Oylama pazartesi 00.00’da (Türkiye saati) kapanır.',
            'Public poll. Voting closes Monday at midnight in Türkiye.',
            'Öffentliche Umfrage. Ende am Montag um Mitternacht (Türkei).',
          )}
        </small>
        <button className="ss-button ss-button--primary" disabled={busy}>
          {tr(
            l,
            'Haftalık soruyu yayımla',
            'Publish weekly question',
            'Wochenfrage veröffentlichen',
          )}
        </button>
        {message && <p role="alert">{message}</p>}
        {id && (
          <Link href={postPath(l, id)}>
            {tr(
              l,
              'Yayımlanan gönderiyi gör',
              'View published post',
              'Veröffentlichten Beitrag öffnen',
            )}
          </Link>
        )}
      </form>
    </section>
  );
}
