'use client';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { BusinessReviewsResponse, EventReviewsResponse, Review } from '@sosyospark/contracts';
import { Button, Dialog } from '@sosyospark/ui';
import { InlineAlert, Panel, PanelBody, PanelHead, RowSkeleton } from '../../components/ui';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { formatRelative } from '../../components/format';
import { eventPath, publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import { ReportDialog } from '../moderation/report-dialog';
import {
  createReview,
  deleteReview,
  fetchBusinessReviews,
  fetchEventReviews,
  updateReview,
} from './reviews-api';
import { reviewsCopy } from './reviews-copy';

type Copy = (typeof reviewsCopy)[Locale];
function ReviewForm({
  locale,
  title,
  review,
  onSave,
  onCancel,
}: {
  locale: Locale;
  title: string;
  review?: Review;
  onSave: (input: { rating: number; body: string }) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = reviewsCopy[locale];
  const id = useId();
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [body, setBody] = useState(review?.body ?? '');
  const bodyLength = Array.from(body.trim()).length;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || rating < 1 || bodyLength < 3) return;
    setBusy(true);
    setError(false);
    try {
      await onSave({ rating, body: body.trim() });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="review-form" onSubmit={(event) => void submit(event)}>
      <h3>{title}</h3>
      <fieldset className="review-stars">
        <legend>{t.rating}</legend>
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value} className={value <= rating ? 'is-active' : ''}>
            <input
              type="radio"
              name={`${id}-rating`}
              value={value}
              checked={rating === value}
              onChange={() => setRating(value)}
              required
              aria-label={`${value} ${t.star}`}
            />
            <span aria-hidden="true">★</span>
          </label>
        ))}
      </fieldset>
      <label className="ss-label" htmlFor={`${id}-body`}>
        {t.body}
      </label>
      <textarea
        id={`${id}-body`}
        className="ss-textarea"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        minLength={3}
        maxLength={2000}
        rows={3}
        required
      />
      <div className="ss-btn-row">
        <Button type="submit" loading={busy} disabled={rating < 1 || bodyLength < 3}>
          {review ? t.update : t.save}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            {t.cancel}
          </Button>
        ) : null}
      </div>
      {error ? <InlineAlert>{t.error}</InlineAlert> : null}
    </form>
  );
}

function ReviewList({
  reviews,
  locale,
  reload,
  compact = false,
}: {
  reviews: Review[];
  locale: Locale;
  reload: () => Promise<void>;
  compact?: boolean;
}) {
  const t = reviewsCopy[locale];
  const [editing, setEditing] = useState<Review | null>(null);
  const [removing, setRemoving] = useState<Review | null>(null);
  const [reporting, setReporting] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div
      className="review-list"
      tabIndex={compact ? 0 : undefined}
      aria-label={compact ? t.latest : undefined}
    >
      {reviews.map((review) => (
        <article
          key={review.publicId}
          className={`review-card${compact ? ' review-card--compact' : ''}`}
        >
          <div className="review-card__head">
            <Link href={publicUserPath(locale, review.author.username)}>
              {review.author.displayName}
            </Link>
            <span className="review-card__stars" aria-label={`${review.rating}/5`}>
              {'★'.repeat(review.rating)}
              <span aria-hidden="true">{'☆'.repeat(5 - review.rating)}</span>
            </span>
          </div>
          <small className="review-card__verified">✓ {t.verified}</small>
          <p className="review-card__body">{review.body}</p>
          <div className="review-card__foot">
            <Link href={`${eventPath(locale, review.event.slug)}#reviews`}>
              {review.event.title}
            </Link>
            <time dateTime={review.createdAt} suppressHydrationWarning>
              {formatRelative(review.createdAt, locale)}
            </time>
          </div>
          <div className="ss-btn-row">
            {review.viewerCanEdit ? (
              <Button variant="ghost" onClick={() => setEditing(review)}>
                {t.edit}
              </Button>
            ) : null}
            {review.viewerCanDelete ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setError(false);
                  setRemoving(review);
                }}
              >
                {t.remove}
              </Button>
            ) : null}
            {review.viewerCanReport ? (
              <Button variant="ghost" onClick={() => setReporting(review)}>
                {t.report}
              </Button>
            ) : null}
          </div>
        </article>
      ))}
      {error ? <InlineAlert>{t.error}</InlineAlert> : null}
      {editing ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={t.edit}
          closeLabel={t.close}
        >
          <ReviewForm
            key={editing.publicId}
            locale={locale}
            title={editing.target === 'event' ? t.event : t.businessForm}
            review={editing}
            onSave={async (input) => {
              await updateReview(editing.publicId, input);
              setEditing(null);
              await reload();
            }}
          />
        </Dialog>
      ) : null}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={t.deleteTitle}
        description={t.deleteBody}
        confirmLabel={t.remove}
        cancelLabel={t.cancel}
        closeLabel={t.close}
        danger
        pending={busy}
        onConfirm={() => {
          if (!removing || busy) return;
          setBusy(true);
          void deleteReview(removing.publicId)
            .then(async () => {
              setRemoving(null);
              await reload();
            })
            .catch(() => setError(true))
            .finally(() => setBusy(false));
        }}
      />
      {reporting ? (
        <ReportDialog
          open
          onOpenChange={(open) => {
            if (!open) setReporting(null);
          }}
          locale={locale}
          targetType="review"
          targetPublicId={reporting.publicId}
          targetLabel={reporting.event.title}
        />
      ) : null}
    </div>
  );
}
function Summary({ summary, t }: { summary: { average: number; count: number }; t: Copy }) {
  return (
    <div className="review-summary">
      <strong>
        {summary.count ? summary.average.toFixed(1) : '—'}
        <small>/5</small>
      </strong>
      <span>
        <span className="review-card__stars" aria-hidden="true">
          ★★★★★
        </span>
        <br />
        {summary.count} {t.count}
      </span>
    </div>
  );
}
export function EventReviewsPanel({ locale, slug }: { locale: Locale; slug: string }) {
  const t = reviewsCopy[locale];
  const [data, setData] = useState<EventReviewsResponse | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError(false);
    try {
      setData(await fetchEventReviews(slug));
    } catch {
      setError(true);
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <Panel>
      <PanelHead title={t.title} />
      <PanelBody>
        <div id="reviews" className="ss-stack">
          {error ? (
            <InlineAlert>
              {t.error}
              <Button variant="ghost" onClick={() => void load()}>
                {t.retry}
              </Button>
            </InlineAlert>
          ) : null}
          {!data && !error ? <RowSkeleton count={2} /> : null}
          {data ? (
            <>
              <Summary summary={data.summary} t={t} />
              <p className="ss-muted-text">{t.help}</p>
              {!data.eligibility.canReviewEvent && !data.ownReviews.event ? (
                <p className="ss-note">
                  {data.eligibility.reason === 'event_not_ended'
                    ? t.future
                    : data.eligibility.reason === 'attendance_not_verified'
                      ? t.attendance
                      : t.unavailable}
                </p>
              ) : null}
              <div className="review-forms">
                {data.eligibility.canReviewEvent && !data.ownReviews.event ? (
                  <ReviewForm
                    locale={locale}
                    title={t.event}
                    onSave={async (input) => {
                      await createReview(slug, { ...input, target: 'event' });
                      await load();
                    }}
                  />
                ) : null}
                {data.eligibility.canReviewBusiness && !data.ownReviews.business ? (
                  <ReviewForm
                    locale={locale}
                    title={`${t.businessForm} · ${data.business?.name ?? ''}`}
                    onSave={async (input) => {
                      await createReview(slug, { ...input, target: 'business' });
                      await load();
                    }}
                  />
                ) : null}
              </div>
              {data.ownReviews.event &&
              !data.reviews.some(
                (review) => review.publicId === data.ownReviews.event?.publicId,
              ) ? (
                <ReviewList reviews={[data.ownReviews.event]} locale={locale} reload={load} />
              ) : null}
              {data.ownReviews.business ? (
                <ReviewList reviews={[data.ownReviews.business]} locale={locale} reload={load} />
              ) : null}
              {data.reviews.length ? (
                <ReviewList reviews={data.reviews} locale={locale} reload={load} />
              ) : (
                <p className="ss-muted-text">{t.empty}</p>
              )}
              {data.nextCursor ? (
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() => {
                    setBusy(true);
                    void fetchEventReviews(slug, data.nextCursor ?? undefined)
                      .then((next) =>
                        setData({ ...next, reviews: [...data.reviews, ...next.reviews] }),
                      )
                      .catch(() => setError(true))
                      .finally(() => setBusy(false));
                  }}
                >
                  {t.more}
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </PanelBody>
    </Panel>
  );
}
export function BusinessReviewsPanel({
  locale,
  slug,
  preview = false,
  onShowAll,
}: {
  locale: Locale;
  slug: string;
  preview?: boolean;
  onShowAll?: () => void;
}) {
  const t = reviewsCopy[locale];
  const [data, setData] = useState<BusinessReviewsResponse | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError(false);
    try {
      setData(await fetchBusinessReviews(slug, preview ? 3 : 20));
    } catch {
      setError(true);
    }
  }, [slug, preview]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <Panel className={preview ? 'business-reviews-preview' : undefined}>
      <PanelHead title={preview ? t.latest : t.business} />
      <PanelBody>
        <div className="ss-stack">
          {error ? (
            <InlineAlert>
              {t.error}
              <Button variant="ghost" onClick={() => void load()}>
                {t.retry}
              </Button>
            </InlineAlert>
          ) : null}
          {!data && !error ? <RowSkeleton count={2} /> : null}
          {data ? (
            <>
              <Summary summary={data.summary} t={t} />
              {!preview && data.eligibleEvents.length ? (
                <div className="review-eligible">
                  <h3>{t.choose}</h3>
                  {data.eligibleEvents.map((event) => (
                    <Link
                      className="ss-button ss-button--secondary"
                      key={event.slug}
                      href={`${eventPath(locale, event.slug)}#reviews`}
                    >
                      {event.title}
                    </Link>
                  ))}
                </div>
              ) : null}
              {data.reviews.length ? (
                <ReviewList
                  reviews={data.reviews}
                  locale={locale}
                  reload={load}
                  compact={preview}
                />
              ) : (
                <p className="ss-muted-text">{t.empty}</p>
              )}
              {preview && onShowAll ? (
                <Button variant="secondary" onClick={onShowAll}>
                  {t.all}
                </Button>
              ) : null}
              {!preview && data.nextCursor ? (
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() => {
                    setBusy(true);
                    void fetchBusinessReviews(slug, 20, data.nextCursor ?? undefined)
                      .then((next) =>
                        setData({ ...next, reviews: [...data.reviews, ...next.reviews] }),
                      )
                      .catch(() => setError(true))
                      .finally(() => setBusy(false));
                  }}
                >
                  {t.more}
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </PanelBody>
    </Panel>
  );
}
