'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { GuestActionProvider } from '../public/guest-login-dialog';
import { api, changed, tr, weeklyHeading, weeklyPath } from './shared';
import { useNeighborhoodData } from './hook';
import { GuestWeeklyPoll, useQuestionUpdates } from './weekly-poll';
import styles from './surface.module.css';

export function WeeklyStrip({ locale }: { locale: Locale }) {
  const { value, reload } = useNeighborhoodData<WeeklyQuestion[]>('neighborhood/weekly');
  useQuestionUpdates(reload);
  const q = value?.[0];
  return q ? (
    <Link href={weeklyPath(locale, q.id)} className={styles.week}>
      <strong>{weeklyHeading(locale)}</strong>
      <span>{q.question}</span> ›
    </Link>
  ) : null;
}
export function PublicWeekly({ locale }: { locale: Locale }) {
  const { value, reload } = useNeighborhoodData<WeeklyQuestion[]>('public/weekly-questions');
  useQuestionUpdates(reload);
  const [selected, setSelected] = useState('');
  const q = value?.find((x) => x.id === selected) ?? value?.[0];
  if (!q) return null;
  return (
    <section className="home-section">
      {(value?.length ?? 0) > 1 ? (
        <label>
          {tr(locale, 'İlçe', 'District', 'Bezirk')}
          <select className="ss-control" value={q.id} onChange={(e) => setSelected(e.target.value)}>
            {value?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.district}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <GuestActionProvider locale={locale} returnPath={weeklyPath(locale, q.id)}>
        <GuestWeeklyPoll question={q} locale={locale} />
      </GuestActionProvider>
    </section>
  );
}
export function WeeklyEditor({ locale: l }: { locale: Locale }) {
  const districts = useNeighborhoodData<{ id: string; name: string }[]>(
    'admin/neighborhood/districts',
  );
  const managed = useNeighborhoodData<WeeklyQuestion[]>('admin/neighborhood/weekly');
  const [editing, setEditing] = useState<WeeklyQuestion | null>(null);
  const [deleting, setDeleting] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [id, setId] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    const options = String(f.get('options'))
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    const resetVotes = f.get('resetVotes') === 'on';
    if (
      editing &&
      editing.totalVotes > 0 &&
      JSON.stringify(options) !== JSON.stringify(editing.options.map((o) => o.body)) &&
      !resetVotes
    ) {
      setMessage(
        tr(
          l,
          'Seçenekleri değiştirmek mevcut oyları sıfırlar. Onay kutusunu işaretle.',
          'Changing choices resets existing votes. Please confirm using the checkbox.',
          'Neue Optionen setzen die Stimmen zurück. Bitte bestätige dies.',
        ),
      );
      return;
    }
    setBusy(true);
    setMessage('');
    setId('');
    try {
      const result = await api<{ id?: string }>(
        editing ? 'admin/neighborhood/weekly/' + editing.id + '/edit' : 'admin/neighborhood/weekly',
        {
          question: f.get('question'),
          options,
          ...(editing ? { resetVotes } : { districtId: f.get('district') }),
        },
      );
      setId(editing?.id ?? result.id ?? '');
      setEditing(null);
      form.reset();
      changed();
    } catch (error) {
      setMessage(
        error instanceof Error && error.message === '409'
          ? tr(
              l,
              'Bu hafta için yayımlanan soruyu aşağıdaki listeden düzenleyebilirsin. Oy alan seçenekleri değiştirmek için sıfırlama onayı gerekir.',
              'Edit the published question below. Changing choices with votes requires reset confirmation.',
              'Bearbeite die veröffentlichte Frage unten. Neue Optionen erfordern eine Bestätigung zum Zurücksetzen.',
            )
          : tr(
              l,
              'İşlem tamamlanamadı. Soruyu ve 2–6 farklı seçeneği kontrol et.',
              'Check the question and 2–6 distinct choices, then retry.',
              'Bitte Frage und 2–6 unterschiedliche Optionen prüfen.',
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove(questionId: string) {
    setBusy(true);
    setMessage('');
    try {
      await api('admin/neighborhood/weekly/' + questionId + '/delete', {});
      setDeleting('');
      if (editing?.id === questionId) setEditing(null);
      if (id === questionId) setId('');
      changed();
    } catch {
      setMessage(
        tr(
          l,
          'Anket silinemedi. Tekrar dene.',
          'Could not delete the poll. Retry.',
          'Umfrage konnte nicht gelöscht werden.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rail-card" id="weekly-editor">
      <div className="rail-card__head">
        <h2>{weeklyHeading(l)}</h2>
      </div>
      <form
        key={editing?.id ?? 'new'}
        className={styles.body + ' ' + styles.form}
        onSubmit={submit}
      >
        {editing && <strong>{tr(l, 'Anketi düzenle', 'Edit poll', 'Umfrage bearbeiten')}</strong>}
        <label>
          {tr(l, 'İlçe', 'District', 'Bezirk')}
          <select
            name="district"
            required
            className="ss-control"
            defaultValue={editing?.districtId ?? ''}
            disabled={Boolean(editing)}
          >
            <option value="">—</option>
            {districts.value?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr(l, 'Soru', 'Question', 'Frage')}
          <input
            className="ss-control"
            required
            minLength={5}
            maxLength={240}
            name="question"
            defaultValue={editing?.question ?? ''}
          />
        </label>
        <label>
          {tr(
            l,
            'Seçenekler (2–6 seçenek, her satıra bir tane)',
            'Choices (2–6, one per line)',
            'Optionen (2–6, eine pro Zeile)',
          )}
          <textarea
            name="options"
            className="ss-control"
            required
            defaultValue={editing?.options.map((o) => o.body).join('\n') ?? ''}
          />
        </label>
        {editing && editing.totalVotes > 0 && (
          <label>
            <span>
              <input type="checkbox" name="resetVotes" />{' '}
              {tr(
                l,
                'Seçenekleri değiştirirsem mevcut oyların sıfırlanmasını onaylıyorum. Sadece soru metnini değiştirmek oyları korur.',
                'I confirm resetting votes if I change the choices. Editing only the question preserves votes.',
                'Ich bestätige das Zurücksetzen der Stimmen bei neuen Optionen. Eine Textänderung behält Stimmen bei.',
              )}
            </span>
          </label>
        )}
        <small>
          {tr(
            l,
            'Soru SosyoSpark anketi olarak yayımlanır. Yeni soru yayımlanana kadar oylama devam eder.',
            'Published as a SosyoSpark poll. Voting continues until a new question is published.',
            'SosyoSpark-Umfrage. Die Abstimmung läuft bis zur nächsten Frage.',
          )}
        </small>
        <div className={styles.actions}>
          <button className="ss-button ss-button--primary" disabled={busy}>
            {editing
              ? tr(l, 'Değişiklikleri kaydet', 'Save changes', 'Änderungen speichern')
              : tr(
                  l,
                  'Haftalık soruyu yayımla',
                  'Publish weekly question',
                  'Wochenfrage veröffentlichen',
                )}
          </button>
          {editing && (
            <button
              type="button"
              disabled={busy}
              className="ss-button ss-button--secondary"
              onClick={() => setEditing(null)}
            >
              {tr(l, 'Vazgeç', 'Cancel', 'Abbrechen')}
            </button>
          )}
        </div>
        {message && <p role="alert">{message}</p>}
        {id && (
          <Link href={weeklyPath(l, id)}>
            {tr(l, 'Anketi gör', 'View poll', 'Umfrage ansehen')}
          </Link>
        )}
      </form>
      <div className={styles.body}>
        <h3>{tr(l, 'Yayımlanan sorular', 'Published questions', 'Veröffentlichte Fragen')}</h3>
        {managed.error ? (
          <button onClick={managed.reload}>
            {tr(l, 'Tekrar dene', 'Retry', 'Erneut versuchen')}
          </button>
        ) : null}
        {managed.value?.length === 0 && (
          <p>
            {tr(
              l,
              'Henüz yayımlanan soru yok.',
              'No published questions yet.',
              'Noch keine Fragen veröffentlicht.',
            )}
          </p>
        )}
        {managed.value?.map((q) => (
          <article key={q.id}>
            <small>
              {q.district} ·{' '}
              {q.active
                ? tr(l, 'Oylama açık', 'Voting open', 'Abstimmung offen')
                : tr(l, 'Tamamlandı', 'Closed', 'Beendet')}
            </small>
            <h3>
              <Link href={weeklyPath(l, q.id)}>{q.question}</Link>
            </h3>
            <div className={styles.actions}>
              <button
                disabled={busy}
                className="ss-button ss-button--secondary"
                onClick={() => {
                  setEditing(q);
                  setMessage('');
                  document.getElementById('weekly-editor')?.scrollIntoView({ block: 'start' });
                }}
              >
                {tr(l, 'Düzenle', 'Edit', 'Bearbeiten')}
              </button>
              <button
                disabled={busy}
                className="ss-button ss-button--secondary"
                onClick={() => setDeleting(q.id)}
              >
                {tr(l, 'Sil', 'Delete', 'Löschen')}
              </button>
            </div>
            {deleting === q.id && (
              <div
                role="group"
                aria-label={tr(l, 'Anket silme onayı', 'Confirm deletion', 'Löschen bestätigen')}
              >
                <p>
                  {tr(
                    l,
                    'Anket yayından kaldırılacak. Silmek istiyor musun?',
                    'This poll will be removed. Delete it?',
                    'Diese Umfrage wird entfernt. Löschen?',
                  )}
                </p>
                <div className={styles.actions}>
                  <button
                    disabled={busy}
                    className="ss-button ss-button--primary"
                    onClick={() => void remove(q.id)}
                  >
                    {tr(l, 'Anketi sil', 'Delete poll', 'Umfrage löschen')}
                  </button>
                  <button
                    disabled={busy}
                    className="ss-button ss-button--secondary"
                    onClick={() => setDeleting('')}
                  >
                    {tr(l, 'Vazgeç', 'Cancel', 'Abbrechen')}
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
