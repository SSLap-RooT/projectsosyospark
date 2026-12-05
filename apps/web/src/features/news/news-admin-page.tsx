'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NewsDecision, NewsItem } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { useIsSuperAdmin } from '../admin/admin-role';
import { decideNews, decideReporter, fetchNews, fetchReporters } from './news-api';
import { NewsHistory, NewsMedia, newsErrorText } from './news-composer';
import { newsCopy } from './news-copy';
import { EditorialAdmin } from './editorial-admin';
import styles from './news.module.css';

export function NewsAdminPage({ locale }: { locale: Locale }) {
  const t = newsCopy[locale];
  const [items, setItems] = useState<NewsItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<NewsItem['status'] | ''>('pending');
  const superAdmin = useIsSuperAdmin();
  const load = useCallback(
    async (cursor?: string) => {
      setBusy(true);
      setError('');
      try {
        const page = await fetchNews(true, cursor, status || undefined);
        setItems((previous) => (cursor ? [...previous, ...page.items] : page.items));
        setCursor(page.nextCursor);
      } catch (e) {
        setError(newsErrorText(e, locale));
      } finally {
        setBusy(false);
      }
    },
    [locale, status],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className={styles.panel}>
      {superAdmin ? <EditorialAdmin locale={locale} /> : null}
      <div className={styles.actions}>
        <h2>{t.review}</h2>
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => void load()}
        >
          {t.refresh}
        </button>
      </div>
      <label className={styles.field}>
        {t.statusFilter}
        <select
          disabled={busy}
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          <option value="">{t.allStatuses}</option>
          {(['pending', 'approved', 'changes_requested', 'rejected', 'removed'] as const).map(
            (s) => (
              <option key={s} value={s}>
                {t[s]}
              </option>
            ),
          )}
        </select>
      </label>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {busy ? <p role="status">{t.loading}</p> : null}
      {!busy && !items.length ? <p>{t.noReports}</p> : null}
      {items.map((item) => (
        <article className={styles.item} key={`${item.publicId}:${item.revision}:${item.status}`}>
          <h3>{item.title}</h3>
          <p className={styles.hint}>
            @{item.username} · {item.provinceName} / {item.districtName} · {t[item.status]}
          </p>
          <p className={styles.reportBody}>{item.body}</p>
          <NewsMedia item={item} />
          {item.reason ? (
            <p>
              {t.reason}: {item.reason}
            </p>
          ) : null}
          {item.publishedRevision && item.publishedRevision !== item.revision ? (
            <p className={styles.hint}>{t.revisionVisible}</p>
          ) : null}
          {item.status !== 'removed' ? (
            <NewsReview item={item} locale={locale} onSaved={() => load()} />
          ) : null}
          <NewsHistory publicId={item.publicId} locale={locale} />
        </article>
      ))}
      {cursor ? (
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => void load(cursor)}
        >
          {t.more}
        </button>
      ) : null}
      {superAdmin ? <ReporterManagement locale={locale} /> : null}
    </div>
  );
}

function NewsReview({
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
  const [decision, setDecision] = useState<NewsDecision['decision']>(
    item.status === 'pending' ? 'approve' : 'remove',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className={styles.form}
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
          await decideNews(item.publicId, { decision, reason, expectedRevision: item.revision });
          await onSaved();
        } catch (e) {
          setError(newsErrorText(e, locale));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className={styles.field}>
        {t.decision}
        <select
          disabled={busy}
          value={decision}
          onChange={(e) => setDecision(e.target.value as NewsDecision['decision'])}
        >
          {item.status === 'pending' ? (
            <>
              <option value="approve">{t.approve}</option>
              <option value="reject">{t.reject}</option>
              <option value="request_changes">{t.request_changes}</option>
            </>
          ) : null}
          <option value="remove">{t.remove}</option>
        </select>
      </label>
      <label className={styles.field}>
        {t.reason}
        <textarea
          required
          minLength={5}
          maxLength={1000}
          disabled={busy}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div>
        <button disabled={busy} className="ss-button ss-button--primary">
          {busy ? t.loading : t.saveDecision}
        </button>
      </div>
      {error ? <p role="alert">{error}</p> : null}
    </form>
  );
}

function ReporterManagement({ locale }: { locale: Locale }) {
  const t = newsCopy[locale];
  const [reporters, setReporters] = useState<
    Awaited<ReturnType<typeof fetchReporters>>['reporters']
  >([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const load = useCallback(
    async (offset = 0) => {
      setBusy(true);
      setError('');
      try {
        const page = await fetchReporters(appliedSearch, offset);
        setReporters((previous) => (offset ? [...previous, ...page.reporters] : page.reporters));
        setNextOffset(page.nextOffset);
      } catch (e) {
        setError(newsErrorText(e, locale));
      } finally {
        setBusy(false);
      }
    },
    [locale, appliedSearch],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <section>
      <div className={styles.actions}>
        <h2>{t.reporters}</h2>
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => void load()}
        >
          {t.refresh}
        </button>
      </div>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (search === appliedSearch) void load();
          else setAppliedSearch(search);
        }}
      >
        <label className={styles.field}>
          {t.searchReporters}
          <input maxLength={80} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div>
          <button className="ss-button ss-button--secondary" disabled={busy}>
            {t.search}
          </button>
        </div>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      {!busy && !reporters.length ? <p>{t.noReporters}</p> : null}
      {reporters.map((r) => (
        <ReporterRow
          key={`${r.userId}:${r.provinceId}:${r.status}`}
          reporter={r}
          locale={locale}
          onSaved={() => load()}
        />
      ))}
      {nextOffset !== null ? (
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => void load(nextOffset)}
        >
          {t.more}
        </button>
      ) : null}
    </section>
  );
}

function ReporterRow({
  reporter: r,
  locale,
  onSaved,
}: {
  reporter: Awaited<ReturnType<typeof fetchReporters>>['reporters'][number];
  locale: Locale;
  onSaved: () => Promise<void>;
}) {
  const t = newsCopy[locale];
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className={styles.item}
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
          await decideReporter(r.userId, r.provinceId, {
            action: r.status === 'active' ? 'revoke' : 'reinstate',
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
      <p>
        <strong>@{r.username}</strong> · {r.provinceName} ·{' '}
        {r.status === 'active' ? t.active : t.revokedStatus}
      </p>
      <label className={styles.field}>
        {t.reason}
        <input
          required
          minLength={5}
          maxLength={1000}
          disabled={busy}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button className="ss-button ss-button--secondary" disabled={busy}>
        {busy ? t.loading : r.status === 'active' ? t.revoke : t.reinstate}
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </form>
  );
}
