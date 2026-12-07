'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  neighborhoodCategories,
  neighborhoodFields,
  neighborhoodOptions,
  neighborhoodPostInput,
  type NeighborhoodCategory,
  type NeighborhoodDraft,
  type NeighborhoodPost,
  type NeighborhoodReply,
  type NeighborhoodState,
} from '@sosyospark/contracts';
import { IconCheck, IconComment } from '../../components/icons';
import { authPath, publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import { actionLabel, api, changed, label, optionLabel, tr } from './shared';
import { useNeighborhoodData } from './hook';
import styles from './surface.module.css';
const err = (l: Locale) =>
  tr(
    l,
    'İşlem tamamlanamadı. Tekrar deneyin.',
    'Could not complete this action. Please retry.',
    'Aktion fehlgeschlagen. Bitte erneut versuchen.',
  );
function Composer({
  locale: l,
  category: c,
  onClose,
}: {
  locale: Locale;
  category: NeighborhoodCategory;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const details = Object.fromEntries(
      neighborhoodFields[c].map((k) => [k, String(f.get(k) ?? '')]),
    );
    const draft: NeighborhoodDraft = {
      category: c,
      title: String(f.get('title')),
      body: String(f.get('body')),
      details,
    };
    if (!neighborhoodPostInput.safeParse(draft).success) {
      setError(
        tr(
          l,
          'Alanları ve anket seçeneklerinin birbirinden farklı olduğunu kontrol edin.',
          'Check fields and distinct poll choices.',
          'Felder und unterschiedliche Optionen prüfen.',
        ),
      );
      return;
    }
    setBusy(true);
    try {
      await api('neighborhood/posts', draft);
      changed();
      onClose();
    } catch {
      setError(err(l));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={styles.form} onSubmit={submit}>
      <h3>{label(l, c)}</h3>
      <label>
        {c === 'poll' ? label(l, 'question') : tr(l, 'Başlık', 'Title', 'Titel')}
        <input name="title" className="ss-control" required minLength={3} maxLength={100} />
      </label>
      {neighborhoodFields[c].map((k) => {
        const options = neighborhoodOptions[c]?.[k];
        return (
          <label key={k}>
            {label(l, k)}
            {options ? (
              <select className="ss-control" name={k} defaultValue="" required>
                <option value="">—</option>
                {options.map((x) => (
                  <option key={x} value={x}>
                    {optionLabel(l, x)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="ss-control"
                name={k}
                type={k === 'when' ? 'datetime-local' : k === 'date' || k === 'time' ? k : 'text'}
                required={k !== 'third'}
                maxLength={120}
              />
            )}
          </label>
        );
      })}
      <label>
        {tr(l, 'Açıklama', 'Description', 'Beschreibung')}
        <textarea className="ss-control" name="body" required={c !== 'poll'} maxLength={1200} />
      </label>
      <div className={styles.actions}>
        <button className="ss-button ss-button--primary" disabled={busy}>
          {tr(l, 'Mahallede paylaş', 'Share with neighbors', 'In der Nachbarschaft teilen')}
        </button>
        <button type="button" className="ss-button ss-button--ghost" onClick={onClose}>
          {tr(l, 'Vazgeç', 'Cancel', 'Abbrechen')}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
function Replies({ locale: l, id, onReply }: { locale: Locale; id: string; onReply: () => void }) {
  const [data, setData] = useState<NeighborhoodReply[]>([]),
    [cursor, setCursor] = useState(''),
    [version, setVersion] = useState(0),
    [more, setMore] = useState(false),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const path = 'neighborhood/posts/' + id + '/replies';
  useEffect(() => {
    let active = true;
    setLoading(true);
    void api<NeighborhoodReply[]>(path + (cursor ? '?cursor=' + cursor : ''))
      .then((rows) => {
        if (active) {
          setData((old) => (cursor ? [...old, ...rows] : rows));
          setMore(rows.length === 30);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError(err(l));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, cursor, version, l]);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    setBusy(true);
    try {
      await api(path, { body: new FormData(f).get('reply') });
      f.reset();
      setCursor('');
      setVersion((n) => n + 1);
      onReply();
    } catch {
      setError(err(l));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.replies}>
      {data.map((r) => (
        <div key={r.id}>
          <Link className={styles.profile} href={publicUserPath(l, r.username)}>
            {r.name}
          </Link>
          <p className={styles.text}>{r.body}</p>
        </div>
      ))}
      {more && (
        <button disabled={loading} onClick={() => setCursor(data.at(-1)!.id)}>
          {tr(l, 'Önceki yanıtlar', 'Earlier replies', 'Ältere Antworten')}
        </button>
      )}
      <form className={styles.form} onSubmit={send}>
        <label>
          {tr(l, 'Yanıtın', 'Your reply', 'Deine Antwort')}
          <input className="ss-control" name="reply" required maxLength={600} />
        </label>
        <button className="ss-button ss-button--secondary" disabled={busy}>
          {tr(l, 'Yanıtla', 'Reply', 'Antworten')}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Card({ locale: l, post: p }: { locale: Locale; post: NeighborhoodPost }) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false),
    [choice, setChoice] = useState(p.choice),
    [counts, setCounts] = useState(p.counts),
    [replyCount, setReplyCount] = useState(p.replies);
  useEffect(() => {
    setChoice(p.choice);
    setCounts(p.counts);
    setReplyCount(p.replies);
  }, [p]);
  async function respond(n: number | null) {
    setBusy(true);
    setFailed(false);
    try {
      await api('neighborhood/posts/' + p.id + '/response', { choice: n });
      setCounts((old) => old.map((v, i) => v + (i === n ? 1 : 0) - (i === choice ? 1 : 0)));
      setChoice(n);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article id={'n-' + p.id} className="post">
      <div className={styles.body}>
        <div className={styles.bar}>
          <Link className={styles.profile} href={publicUserPath(l, p.username)}>
            {p.name} <small>@{p.username}</small>
          </Link>
          <span className="ss-tag">{label(l, p.category)}</span>
        </div>
        <small>{new Date(p.created).toLocaleString(l)}</small>
        <h3>{p.title}</h3>
        {p.body && <p className={styles.text}>{p.body}</p>}
        {p.category === 'poll' ? (
          <div className="poll">
            {['first', 'second', 'third']
              .filter((k) => p.details[k])
              .map((k, i) => (
                <button
                  key={k}
                  disabled={busy || choice !== null}
                  className={'poll__option' + (choice === i ? ' is-voted' : '')}
                  aria-pressed={choice === i}
                  onClick={() => void respond(i)}
                >
                  <span className="poll__label">{p.details[k]}</span>
                  {choice !== null && <span className="poll__pct">{counts[i]}</span>}
                </button>
              ))}
          </div>
        ) : (
          <div className={styles.meta}>
            {Object.entries(p.details).map(([k, v]) => (
              <small key={k}>
                {label(l, k)} · {neighborhoodOptions[p.category]?.[k] ? optionLabel(l, v) : v}
              </small>
            ))}
          </div>
        )}
        <div className={styles.actions}>
          <button
            className="ss-button ss-button--secondary"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <IconComment size={17} />
            {tr(l, 'Yanıtlar', 'Replies', 'Antworten')} · {replyCount}
          </button>
          {['help', 'petition', 'meet'].includes(p.category) && (
            <button
              disabled={busy}
              className={
                'ss-button ' + (choice === null ? 'ss-button--secondary' : 'ss-button--primary')
              }
              aria-pressed={choice !== null}
              onClick={() => void respond(choice === null ? 0 : null)}
            >
              <IconCheck size={17} />
              {actionLabel(l, p.category)} · {counts[0]}
            </button>
          )}
        </div>
        {failed && <p role="alert">{err(l)}</p>}
        {open && <Replies locale={l} id={p.id} onReply={() => setReplyCount((n) => n + 1)} />}
      </div>
    </article>
  );
}
function Stream({ locale: l, filter }: { locale: Locale; filter: string }) {
  const [data, setData] = useState<NeighborhoodPost[]>([]),
    [cursor, setCursor] = useState(''),
    [more, setMore] = useState(false),
    [version, setVersion] = useState(0),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    function refresh() {
      setCursor('');
      setVersion((v) => v + 1);
    }
    window.addEventListener('neighborhood-updated', refresh);
    return () => window.removeEventListener('neighborhood-updated', refresh);
  }, []);
  useEffect(() => {
    let active = true;
    setBusy(true);
    const params = new URLSearchParams();
    if (filter) params.set('category', filter);
    if (cursor) params.set('cursor', cursor);
    void api<NeighborhoodPost[]>('neighborhood/posts?' + params)
      .then((rows) => {
        if (active) {
          setData((old) => (cursor ? [...old, ...rows] : rows));
          setMore(rows.length === 20);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [filter, cursor, version]);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id && data.some((p) => 'n-' + p.id === id))
      document.getElementById(id)?.scrollIntoView({ block: 'center' });
  }, [data]);
  return (
    <div className={styles.stream}>
      {data.map((p) => (
        <Card post={p} locale={l} key={p.id} />
      ))}
      {!busy && !error && !data.length && (
        <p>{tr(l, 'Henüz paylaşım yok.', 'No posts yet.', 'Noch keine Beiträge.')}</p>
      )}
      {error && (
        <button onClick={() => setVersion((v) => v + 1)}>
          {tr(l, 'Tekrar dene', 'Retry', 'Erneut versuchen')}
        </button>
      )}
      {more && (
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => setCursor(data.at(-1)!.id)}
        >
          {tr(l, 'Daha fazla paylaşım', 'More posts', 'Weitere Beiträge')}
        </button>
      )}
    </div>
  );
}
export function NeighborhoodPage({ locale: l }: { locale: Locale }) {
  const state = useNeighborhoodData<NeighborhoodState>('neighborhood/settings');
  const [category, setCategory] = useState<NeighborhoodCategory | null>(null),
    [filter, setFilter] = useState('');
  return (
    <div className={styles.stream}>
      <div className={styles.bar}>
        <h1 className="ss-head__title">
          {tr(l, 'Mahallem', 'My neighborhood', 'Meine Nachbarschaft')}
        </h1>
        <small>{state.value?.district}</small>
      </div>
      {state.error && (
        <button onClick={state.reload}>{tr(l, 'Tekrar dene', 'Retry', 'Erneut versuchen')}</button>
      )}
      {state.value &&
        (state.value.eligible ? (
          <>
            <section className="rail-card">
              <div className="rail-card__head">
                <h2>{state.value.current?.name}</h2>
              </div>
              <div className={styles.body}>
                {category ? (
                  <Composer
                    key={category}
                    locale={l}
                    category={category}
                    onClose={() => {
                      setCategory(null);
                    }}
                  />
                ) : (
                  <>
                    <strong>
                      {tr(
                        l,
                        'Ne paylaşmak istersin?',
                        'What would you like to share?',
                        'Was möchtest du teilen?',
                      )}
                    </strong>
                    <div className={styles.grid}>
                      {neighborhoodCategories.map((c) => (
                        <button
                          key={c}
                          className="ss-button ss-button--secondary"
                          onClick={() => setCategory(c)}
                        >
                          {label(l, c)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
            <label className={styles.field}>
              {tr(
                l,
                'Paylaşımları kategoriye göre filtrele',
                'Filter posts by category',
                'Beiträge nach Kategorie filtern',
              )}
              <select
                className="ss-control"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">
                  {tr(l, 'Tüm kategoriler', 'All categories', 'Alle Kategorien')}
                </option>
                {neighborhoodCategories.map((c) => (
                  <option key={c} value={c}>
                    {label(l, c)}
                  </option>
                ))}
              </select>
            </label>
            <Stream key={filter} locale={l} filter={filter} />
          </>
        ) : (
          <Link href={authPath(l, 'locationSettings') + '#mahalle'}>
            {tr(l, 'Mahallemi Belirle', 'Select my neighborhood', 'Nachbarschaft wählen')}
          </Link>
        ))}
    </div>
  );
}
