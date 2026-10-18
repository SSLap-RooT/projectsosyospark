'use client';

import { getStoryResponseSchema, type Story } from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../components/format';
import { IconBookmark, IconClose, IconHeart, IconSend, IconTrash } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { publicUserPath, storyPath } from '../auth/routes';
import {
  deleteStory,
  FeedApiError,
  likeStory,
  saveStory,
  shareStoryDm,
  unlikeStory,
  unsaveStory,
} from './feed-api';
import { getMessages, type Locale } from '../locale';
import { cachedRequest } from '../auth/client-request-cache';

const copy = {
  tr: { missing: 'Bu hikâye artık görüntülenemiyor.', close: 'Kapat', loading: 'Yükleniyor…' },
  en: { missing: 'This story is no longer available.', close: 'Close', loading: 'Loading…' },
  de: { missing: 'Diese Story ist nicht mehr verfügbar.', close: 'Schließen', loading: 'Lädt…' },
} as const;

const SWIPE_THRESHOLD = 48;
function loadStorySession(publicId: string) {
  return cachedRequest(
    `story:session:${publicId}`,
    30_000,
    async () => {
      const response = await fetch(`/api/v1/stories/${publicId}`, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });
      if (!response.ok) throw new Error('story');
      return getStoryResponseSchema.parse(await response.json());
    },
    { session: { parse: (value) => getStoryResponseSchema.parse(value) } },
  );
}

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
  const [shareOpen, setShareOpen] = useState(false);
  const [shareRecipient, setShareRecipient] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  const story = items[index] ?? null;
  const nextMediaUrl = items[index + 1]?.media.url;
  const nextMediaMimeType = items[index + 1]?.media.mimeType;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const parsed = await loadStorySession(publicId);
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

  useEffect(() => {
    if (!nextMediaUrl || !nextMediaMimeType) return;
    // The visible item loads at high priority. Only warm its immediate successor
    // so multiple videos cannot compete for bandwidth during the first paint.
    if (!nextMediaMimeType.startsWith('video/')) {
      const image = new Image();
      image.decoding = 'async';
      image.src = nextMediaUrl;
      return;
    }
    const video = document.createElement('video');
    video.preload = 'auto';
    video.src = nextMediaUrl;
    video.load();
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [nextMediaUrl, nextMediaMimeType]);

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

  function patchStory(publicId: string, patch: Partial<Story>) {
    setItems((current) =>
      current.map((item) => (item.publicId === publicId ? { ...item, ...patch } : item)),
    );
  }

  async function onToggleLike() {
    if (!story || busy) return;
    setActionError(null);
    setBusy(true);
    try {
      const result = story.likedByViewer
        ? await unlikeStory(story.publicId)
        : await likeStory(story.publicId);
      patchStory(story.publicId, {
        likedByViewer: result.liked,
        likeCount: result.likeCount,
      });
    } catch {
      setActionError(messages.feed.storyLikeError);
    } finally {
      setBusy(false);
    }
  }

  async function onToggleSave() {
    if (!story || busy) return;
    setActionError(null);
    setBusy(true);
    try {
      const result = story.savedByViewer
        ? await unsaveStory(story.publicId)
        : await saveStory(story.publicId);
      patchStory(story.publicId, { savedByViewer: result.saved });
    } catch {
      setActionError(messages.feed.storySaveError);
    } finally {
      setBusy(false);
    }
  }

  async function onShareSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!story || shareBusy) return;
    const recipient = shareRecipient.trim();
    if (!recipient) return;
    setShareBusy(true);
    setShareError(null);
    try {
      const lookup = await fetch(`/api/v1/users/${encodeURIComponent(recipient)}`, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      if (!lookup.ok) {
        setShareError(messages.feed.storyShareError);
        return;
      }
      const parsed = (await lookup.json()) as { user?: { userId?: string } };
      const recipientUserId = parsed.user?.userId;
      if (!recipientUserId) {
        setShareError(messages.feed.storyShareError);
        return;
      }
      await shareStoryDm(story.publicId, recipientUserId);
      setShareOpen(false);
      setShareRecipient('');
    } catch {
      setShareError(messages.feed.storyShareError);
    } finally {
      setShareBusy(false);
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
            story.media.mimeType.startsWith('video/') ? (
              <video
                key={story.publicId}
                className="storyview__video"
                src={story.media.url}
                autoPlay
                playsInline
                muted
                loop
                controls={false}
                preload="auto"
              />
            ) : (
              <img src={story.media.url} alt="" decoding="async" fetchPriority="high" />
            )
          ) : (
            <p className="storyview__notice">{t.loading}</p>
          )}
        </div>

        {story?.text ? <p className="storyview__text">{story.text}</p> : null}

        {story && !story.viewerCanDelete && new Date(story.expiresAt).getTime() > Date.now() ? (
          <footer className="storyview__actions">
            <button
              type="button"
              className={`storyview__icon${story.likedByViewer ? ' is-on' : ''}`}
              onClick={() => void onToggleLike()}
              disabled={busy}
              aria-label={story.likedByViewer ? messages.feed.storyUnlike : messages.feed.storyLike}
              aria-pressed={story.likedByViewer}
            >
              <IconHeart size={20} />
              {story.likeCount > 0 ? (
                <span className="storyview__count">{story.likeCount}</span>
              ) : null}
            </button>
            <button
              type="button"
              className={`storyview__icon${story.savedByViewer ? ' is-on' : ''}`}
              onClick={() => void onToggleSave()}
              disabled={busy}
              aria-label={story.savedByViewer ? messages.feed.storyUnsave : messages.feed.storySave}
              aria-pressed={story.savedByViewer}
            >
              <IconBookmark size={20} />
            </button>
            <button
              type="button"
              className="storyview__icon"
              onClick={() => setShareOpen(true)}
              disabled={busy}
              aria-label={messages.feed.storyShare}
            >
              <IconSend size={20} />
            </button>
          </footer>
        ) : null}

        {actionError ? (
          <p className="storyview__notice storyview__notice--error" role="alert">
            {actionError}
          </p>
        ) : null}

        {shareOpen ? (
          <div className="storyview__share" role="dialog" aria-modal="true">
            <form className="storyview__share-card" onSubmit={(event) => void onShareSubmit(event)}>
              <h2>{messages.feed.storyShareTitle}</h2>
              <label htmlFor="story-share-recipient">{messages.feed.storySharePrompt}</label>
              <input
                id="story-share-recipient"
                value={shareRecipient}
                onChange={(event) => setShareRecipient(event.target.value)}
                autoComplete="off"
                autoFocus
              />
              {shareError ? <p className="storyview__share-error">{shareError}</p> : null}
              <div className="storyview__share-actions">
                <button
                  type="button"
                  className="ss-btn ss-btn--ghost"
                  onClick={() => {
                    setShareOpen(false);
                    setShareError(null);
                  }}
                >
                  {messages.feed.storyShareCancel}
                </button>
                <button
                  type="submit"
                  className="ss-btn ss-btn--primary"
                  disabled={shareBusy || shareRecipient.trim().length === 0}
                >
                  {messages.feed.storyShareSend}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </main>
  );
}
