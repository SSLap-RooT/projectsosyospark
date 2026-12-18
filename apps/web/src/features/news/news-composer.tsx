'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { NewsEligibility, NewsItem, Post } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { fetchPost, uploadPostMedia, FeedApiError } from '../feed/feed-api';
import { postPath } from '../auth/routes';
import {
  decideNews,
  fetchNews,
  fetchNewsEligibility,
  fetchNewsHistory,
  submitNews,
} from './news-api';
import { newsCopy } from './news-copy';
import { editorialAdminCopy, editorialCategoryNames } from './editorial-copy';
import styles from './news.module.css';

const archiveConsent = {
  tr: 'Onaylanan haberimi, kullanıcı adımı ve görsellerimi herkese açık arşivde yayımla. Ziyaretçiler üye olmadan okuyabilir ve haber Google’da görünebilir. Seçimi kaldırırsan haber yalnızca ilindeki akışta yayımlanır.',
  en: 'Publish my approved story, username and media in the public archive. Visitors can read it without an account and it may appear on Google. Clear this option to publish only in your province’s feed.',
  de: 'Veröffentliche meine freigegebene Nachricht, meinen Benutzernamen und meine Medien im öffentlichen Archiv. Besucher können sie ohne Konto lesen und sie kann bei Google erscheinen. Ohne diese Auswahl erscheint sie nur im Feed deiner Provinz.',
} as const;

export function newsErrorText(error: unknown, locale: Locale) {
  const t = newsCopy[locale];
  if (!(error instanceof FeedApiError)) return t.error;
  if (error.code === 'NEWS_LOCATION_CHANGED') return t.access;
  if (error.code === 'NEWS_MEDIA_INVALID') return t.mediaInvalid;
  if (error.code === 'NEWS_DAILY_LIMIT') return t.quotaError;
  if (error.status === 409) return t.conflict;
  if (error.status === 403) return t.access;
  return t.error;
}

export function NewsHistory({ publicId, locale }: { publicId: string; locale: Locale }) {
  const [events, setEvents] = useState<
    Awaited<ReturnType<typeof fetchNewsHistory>>['events'] | null
  >(null);
  const [error, setError] = useState(false);
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open && !events)
          void fetchNewsHistory(publicId)
            .then((r) => {
              setEvents(r.events);
              setError(false);
            })
            .catch(() => setError(true));
      }}
    >
      <summary>{newsCopy[locale].history}</summary>
      {error ? <p role="alert">{newsCopy[locale].error}</p> : null}
      <ol className={styles.history}>
        {events?.map((e, i) => (
          <li key={i}>
            {new Date(e.createdAt).toLocaleString(locale)} · {e.actorUsername ?? 'SosyoSpark'} ·{' '}
            {newsCopy[locale][e.action as keyof (typeof newsCopy)[typeof locale]] ??
              newsCopy[locale].history}
            {e.reason ? ` — ${e.reason}` : ''}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function NewsMedia({ item }: { item: NewsItem }) {
  return (
    <div className={styles.media}>
      {item.media.map((m) => (
        <figure key={m.token}>
          {m.mediaType === 'video' ? (
            <video src={m.url} controls preload="metadata" playsInline />
          ) : (
            <img src={m.url} alt={item.title} loading="lazy" />
          )}
        </figure>
      ))}
    </div>
  );
}

export function NewsComposer({
  locale,
  onCreated,
}: {
  locale: Locale;
  onCreated?: (post: Post) => void;
}) {
  const t = newsCopy[locale];
  const [eligibility, setEligibility] = useState<NewsEligibility | null>(null);
  const [items, setItems] = useState<NewsItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<NewsItem | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const formStart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editing) {
      formStart.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      formStart.current?.querySelector('input')?.focus();
    }
  }, [editing]);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [e, page] = await Promise.all([fetchNewsEligibility(), fetchNews()]);
      setEligibility(e);
      setItems(page.items);
      setCursor(page.nextCursor);
    } catch (e) {
      setError(newsErrorText(e, locale));
    } finally {
      setLoading(false);
    }
  }, [locale]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className={styles.panel}>
      <h2>{t.title}</h2>
      <p className={styles.hint}>{t.hint}.</p>
      <p className={styles.hint}>{t.audience}</p>
      {loading ? <p role="status">{t.loading}</p> : null}
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <button className="ss-button ss-button--sm" onClick={() => void load()}>
            {t.retry}
          </button>
        </div>
      ) : null}
      {eligibility ? (
        <>
          <div className={styles.quota}>
            <span>
              {eligibility.provinceName} · {t.quota}:{' '}
              <strong>
                {eligibility.unlimited
                  ? t.unlimited
                  : `${Math.max(0, eligibility.dailyLimit - eligibility.submissionsToday)}/${eligibility.dailyLimit}`}
              </strong>
            </span>
            <span>
              {t.progress}: <strong>{eligibility.approvedCount}/10</strong>
            </span>
          </div>
          {eligibility.reporterStatus === 'active' ? (
            <p className={styles.success}>{t.reporter}</p>
          ) : null}
          {eligibility.reporterStatus === 'revoked' ? (
            <p className={styles.hint}>{t.revoked}</p>
          ) : null}
          <div ref={formStart}>
            {editing ||
            eligibility.unlimited ||
            eligibility.submissionsToday < eligibility.dailyLimit ? (
              <NewsForm
                key={editing?.publicId ?? `new-${formVersion}`}
                locale={locale}
                item={editing}
                reporter={eligibility.reporterStatus === 'active'}
                onCancel={() => setEditing(null)}
                onSaved={async (item) => {
                  setEditing(null);
                  setFormVersion((v) => v + 1);
                  setSaved(true);
                  await load();
                  if (item.postPublicId && item.status === 'approved' && onCreated) {
                    try {
                      const post = await fetchPost(item.postPublicId);
                      onCreated(post);
                    } catch {
                      /* Saved news remains available in My reports. */
                    }
                  }
                }}
              />
            ) : (
              <p className={styles.hint}>{t.quotaError}</p>
            )}
          </div>
        </>
      ) : null}
      {saved ? (
        <p role="status" className={styles.success}>
          {t.saved}
        </p>
      ) : null}
      <h3>{t.mine}</h3>
      {!loading && !items.length ? <p className={styles.hint}>{t.empty}</p> : null}
      {items.map((item) => (
        <article className={styles.item} key={`${item.publicId}:${item.revision}`}>
          <NewsMedia item={item} />
          <strong>{item.title}</strong>
          {item.body ? <p className={styles.reportBody}>{item.body}</p> : null}
          <p className={styles.hint}>
            {item.provinceName} / {item.districtName} · {t[item.status]}
          </p>
          {item.reason ? <p>{item.reason}</p> : null}
          {item.publishedRevision && item.publishedRevision !== item.revision ? (
            <p className={styles.hint}>{t.revisionVisible}</p>
          ) : null}
          <div className={styles.actions}>
            {item.status !== 'removed' && item.provinceId === eligibility?.provinceId ? (
              <button
                className="ss-button ss-button--secondary ss-button--sm"
                onClick={() => {
                  setEditing(item);
                  setSaved(false);
                }}
              >
                {t.edit}
              </button>
            ) : null}
            {item.postPublicId && item.status !== 'removed' ? (
              <a href={postPath(locale, item.postPublicId)}>{t.viewPost}</a>
            ) : null}
          </div>
          {item.status !== 'removed' ? (
            <WithdrawNews item={item} locale={locale} onSaved={load} />
          ) : null}
          <NewsHistory publicId={item.publicId} locale={locale} />
        </article>
      ))}
      {cursor ? (
        <button
          className="ss-button ss-button--secondary"
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            try {
              const page = await fetchNews(false, cursor);
              setItems((prev) => [...prev, ...page.items]);
              setCursor(page.nextCursor);
            } catch (e) {
              setError(newsErrorText(e, locale));
            } finally {
              setLoading(false);
            }
          }}
        >
          {t.more}
        </button>
      ) : null}
    </div>
  );
}

function WithdrawNews({
  item,
  locale,
  onSaved,
}: {
  item: NewsItem;
  locale: Locale;
  onSaved: () => Promise<void>;
}) {
  const t = newsCopy[locale];
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <details>
      <summary>{t.remove}</summary>
      <form
        className={styles.form}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await decideNews(item.publicId, {
              decision: 'remove',
              expectedRevision: item.revision,
              reason,
            });
            await onSaved();
          } catch (e) {
            setError(newsErrorText(e, locale));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className={styles.field}>
          {t.reason}
          <input
            required
            minLength={5}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <button disabled={busy} className="ss-button ss-button--secondary">
          {t.remove}
        </button>
        {error ? <p role="alert">{error}</p> : null}
      </form>
    </details>
  );
}

function NewsForm({
  locale,
  reporter,
  item,
  onSaved,
  onCancel,
}: {
  locale: Locale;
  reporter: boolean;
  item: NewsItem | null;
  onSaved: (item: NewsItem) => Promise<void>;
  onCancel: () => void;
}) {
  const t = newsCopy[locale];
  const [title, setTitle] = useState(item?.title ?? '');
  const [body, setBody] = useState(item?.body ?? '');
  const [publicArchive, setPublicArchive] = useState(item ? (item.publicArchive ?? false) : true);
  const [category, setCategory] = useState<NonNullable<NewsItem['category']>>(
    item?.category ?? 'news',
  );
  const [media, setMedia] = useState<
    { token: string; mediaType: 'image' | 'video'; url?: string }[]
  >(item?.media ?? []);
  const previews = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const url of previews.current) URL.revokeObjectURL(url);
    },
    [],
  );
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitLabel = publicArchive
    ? item
      ? t.publicRevise
      : reporter
        ? t.publicPublish
        : t.publicSubmit
    : item
      ? t.revise
      : reporter
        ? t.publish
        : t.submit;
  async function upload(files: FileList | null) {
    if (!files?.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = [...media];
      for (const file of Array.from(files).slice(0, 4 - media.length)) {
        const result = await uploadPostMedia(file);
        const url = URL.createObjectURL(file);
        previews.current.push(url);
        next.push({ token: result.mediaToken, mediaType: result.media.mediaType, url });
        setMedia([...next]);
      }
    } catch (e) {
      setError(newsErrorText(e, locale));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await submitNews(
        {
          title,
          body,
          mediaTokens: media.map((m) => m.token),
          originalMediaConfirmed: true,
          publicArchive,
          ...(category !== 'news' ? { category } : {}),
          ...(item ? { expectedRevision: item.revision } : {}),
        },
        item?.publicId,
      );
      await onSaved(saved);
    } catch (e) {
      setError(newsErrorText(e, locale));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={styles.form} onSubmit={(e) => void submit(e)}>
      <label className={styles.field}>
        {t.heading}
        <input
          required
          minLength={5}
          maxLength={140}
          value={title}
          disabled={busy}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className={styles.field}>
        {t.body}
        <textarea
          maxLength={1800}
          value={body}
          disabled={busy}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      <p className={styles.hint}>{t.mediaHint}</p>
      <label className={styles.field}>
        {editorialAdminCopy[locale].category}
        <select
          value={category}
          disabled={busy}
          onChange={(e) => setCategory(e.target.value as typeof category)}
        >
          {Object.entries(editorialCategoryNames[locale]).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={publicArchive}
          disabled={busy}
          onChange={(e) => setPublicArchive(e.target.checked)}
        />
        {archiveConsent[locale]}
      </label>
      <div className={styles.actions}>
        <label className={styles.file}>
          {t.media}
          <input
            aria-label={t.media}
            type="file"
            accept=".jpg,.jpeg,.png,.mp4,.mov,.flv"
            multiple
            disabled={busy || media.length >= 4}
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
        <label className={styles.file}>
          {t.camera}
          <input
            aria-label={t.camera}
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            disabled={busy || media.length >= 4}
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
        <label className={styles.file}>
          {t.video}
          <input
            aria-label={t.video}
            type="file"
            accept="video/mp4,video/quicktime"
            capture="environment"
            disabled={busy || media.length >= 4}
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {media.map((m, i) => (
        <div className={styles.actions} key={m.token}>
          {m.url ? (
            <div className={styles.preview}>
              {m.mediaType === 'image' ? (
                <img src={m.url} alt={`${t.media} ${i + 1}`} />
              ) : (
                <video src={m.url} controls preload="metadata" playsInline />
              )}
            </div>
          ) : null}
          <span>
            {i + 1}. {m.mediaType === 'video' ? t.video : t.camera}
          </span>
          <button
            type="button"
            className="ss-button ss-button--ghost ss-button--sm"
            disabled={busy}
            onClick={() => setMedia((prev) => prev.filter((v) => v.token !== m.token))}
          >
            {t.remove} {i + 1}
          </button>
        </div>
      ))}
      <label className={styles.check}>
        <input
          type="checkbox"
          required
          checked={confirmed}
          disabled={busy}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        {t.ownership}
      </label>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <button
          className="ss-button ss-button--primary"
          disabled={busy || !confirmed || !media.length}
        >
          {busy ? t.loading : submitLabel}
        </button>
        {item ? (
          <button
            type="button"
            className="ss-button ss-button--ghost"
            disabled={busy}
            onClick={onCancel}
          >
            {t.cancel}
          </button>
        ) : null}
      </div>
    </form>
  );
}
