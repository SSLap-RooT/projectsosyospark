'use client';

import { getStoryResponseSchema, type Story } from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../components/format';
import { IconClose, IconTrash } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { publicUserPath, storyPath } from '../auth/routes';
import { deleteStory, FeedApiError } from './feed-api';
import { getMessages, type Locale } from '../locale';

const copy = {
  tr: { missing: 'Bu hikâye artık görüntülenemiyor.', close: 'Kapat', loading: 'Yükleniyor…' },
  en: { missing: 'This story is no longer available.', close: 'Close', loading: 'Loading…' },
  de: { missing: 'Diese Story ist nicht mehr verfügbar.', close: 'Schließen', loading: 'Lädt…' },
} as const;

const SWIPE_THRESHOLD = 48;

/**
 * Full-screen story viewer. Deliberately outside the app shell: a story takes
 * over the screen like it does in every social product. Multiple items from the
 * same author play in one session with progress segments.
 */
export function StoryPage({
  publicId,
  locale = 'tr',
  backHref,
}: {
  publicId: string;
  locale?: Locale;
  backHref: string;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [items, setItems] = useState<Story[]>([]);
  const [index, setIndex] = useState(0);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const story = items[index] ?? null;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/v1/stories/${publicId}`, {
          headers: { Accept: 'application/json' },
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('story');
        const parsed = getStoryResponseSchema.parse(await response.json());
        if (!active) return;
        const sessionItems = parsed.items.length > 0 ? parsed.items : [parsed.story];
        const start = Math.max(
          0,
          sessionItems.findIndex((item) => item.publicId === parsed.story.publicId),
        );
        setItems(sessionItems);
        setIndex(start);
      } catch {
        if (active) setMissing(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [publicId]);

  const goTo = useCallback(
    (nextIndex: number) => {
      const next = items[nextIndex];
      if (!next) {
        window.location.assign(backHref);
        return;
      }
      setIndex(nextIndex);
      window.history.replaceState(null, '', storyPath(locale, next.publicId));
      if (!next.viewedByViewer && !next.viewerCanDelete) {
        void fetch(`/api/v1/stories/${next.publicId}`, {
          headers: { Accept: 'application/json' },
          credentials: 'include',
          cache: 'no-store',
        })
          .then(async (response) => {
            if (!response.ok) return;
            const parsed = getStoryResponseSchema.parse(await response.json());
            setItems((current) =>
              current.map((item) =>
                item.publicId === parsed.story.publicId
                  ? { ...item, viewedByViewer: true, viewerCount: parsed.story.viewerCount }
                  : item,
              ),
            );
          })
          .catch(() => undefined);
      }
    },
    [backHref, items, locale],
  );

  const goNext = useCallback(() => goTo(index + 1), [goTo, index]);
  const goPrevious = useCallback(() => {
    if (index <= 0) return;
    goTo(index - 1);
  }, [goTo, index]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') goNext();
      if (event.key === 'ArrowLeft') goPrevious();
      if (event.key === 'Escape') window.location.assign(backHref);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [backHref, goNext, goPrevious]);

  async function onDelete() {
    if (!story?.viewerCanDelete || busy) return;
    setBusy(true);
    try {
      await deleteStory(story.publicId);
      const remaining = items.filter((item) => item.publicId !== story.publicId);
      if (remaining.length === 0) {
        window.location.assign(backHref);
        return;
      }
      const nextIndex = Math.min(index, remaining.length - 1);
      setItems(remaining);
      setIndex(nextIndex);
      const next = remaining[nextIndex];
      if (next) window.history.replaceState(null, '', storyPath(locale, next.publicId));
    } catch (error) {
      if (!(error instanceof FeedApiError)) setMissing(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="storyview">
      <div className="storyview__frame">
        {items.length > 1 ? (
          <div className="storyview__progress" aria-hidden="true">
            {items.map((item, itemIndex) => (
              <span
                key={item.publicId}
                className={`storyview__segment${itemIndex <= index ? ' is-active' : ''}${itemIndex === index ? ' is-current' : ''}`}
              />
            ))}
          </div>
        ) : null}

        <header className="storyview__bar">
          {story ? (
            <Link
              className="storyview__author"
              href={publicUserPath(locale, story.author.username)}
            >
              <UserAvatar name={story.author.displayName} size="sm" />
              <span className="storyview__ident">
                <strong>{story.author.displayName}</strong>
                <span suppressHydrationWarning>{formatRelative(story.createdAt, locale)}</span>
              </span>
            </Link>
          ) : (
            <span className="storyview__ident">
              <strong>{messages.shell.storiesTitle}</strong>
            </span>
          )}
          {story?.viewerCanDelete ? (
            <button
              type="button"
              className="storyview__action"
              onClick={() => void onDelete()}
              disabled={busy}
              aria-label={messages.feed.storyDelete}
            >
              <IconTrash size={20} />
            </button>
          ) : null}
          <Link className="storyview__close" href={backHref} aria-label={t.close}>
            <IconClose size={22} />
          </Link>
        </header>

        <div
          className="storyview__stage"
          onTouchStart={(event) => {
            touchStartX.current = event.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            const end = event.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (start == null || end == null) return;
            const delta = end - start;
            if (delta <= -SWIPE_THRESHOLD) goNext();
            if (delta >= SWIPE_THRESHOLD) goPrevious();
          }}
        >
          {items.length > 1 ? (
            <>
              <button
                type="button"
                className="storyview__hit storyview__hit--prev"
                aria-label={messages.feed.storyPrevious}
                onClick={goPrevious}
                disabled={index <= 0}
              />
              <button
                type="button"
                className="storyview__hit storyview__hit--next"
                aria-label={messages.feed.storyNext}
                onClick={goNext}
              />
            </>
          ) : null}
          {missing ? (
            <p className="storyview__notice" role="alert">
              {t.missing}
            </p>
          ) : story ? (
            <img src={story.media.url} alt="" />
          ) : (
            <p className="storyview__notice">{t.loading}</p>
          )}
        </div>

        {story?.text ? <p className="storyview__text">{story.text}</p> : null}
      </div>
    </main>
  );
}
