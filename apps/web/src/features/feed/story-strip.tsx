'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import {
  MAX_ACTIVE_STORIES,
  groupStoriesIntoRings,
  type SessionUser,
  type Story,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useRef, type ChangeEvent } from 'react';
import { IconPlus } from '../../components/icons';
import { storyPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';

/**
 * Horizontal story rail. Each author appears once; extra active stories are a
 * count on that ring, then play in sequence in the viewer.
 */
export function StoryStrip({
  messages,
  locale,
  stories,
  user,
  uploading,
  activeCount,
  maxActive = MAX_ACTIVE_STORIES,
  onPick,
}: {
  messages: Messages;
  locale: Locale;
  stories: Story[];
  user: SessionUser;
  uploading: boolean;
  activeCount?: number;
  maxActive?: number;
  onPick: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const railLabels =
    locale === 'tr'
      ? ['Önceki hikâyeler', 'Sonraki hikâyeler']
      : locale === 'de'
        ? ['Vorherige Stories', 'Nächste Stories']
        : ['Previous stories', 'Next stories'];
  function scroll(direction: number) {
    const element = track.current;
    element?.scrollBy({
      left: direction * Math.max(180, element.clientWidth * 0.75),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  const rings = groupStoriesIntoRings(stories, user.id);
  const quotaUsed =
    activeCount ?? rings.find((ring) => ring.author.userId === user.id)?.storyCount ?? 0;
  const atLimit = quotaUsed >= maxActive;
  const quotaLabel = messages.feed.storyQuota
    .replace('{active}', String(quotaUsed))
    .replace('{max}', String(maxActive));
  const initial = user.profile.displayName.trim().slice(0, 1).toUpperCase() || '?';

  return (
    <section className="stories" aria-label={messages.shell.storiesTitle}>
      <p className="stories__quota">
        {messages.shell.storiesTitle}
        <span>{quotaLabel}</span>
      </p>
      <div className="stories__controls">
        <button
          type="button"
          className="stories__arrow"
          aria-label={railLabels[0]}
          onClick={() => scroll(-1)}
        >
          ‹
        </button>
        <div
          className="stories__track ss-scroll-x"
          ref={track}
          tabIndex={0}
          role="group"
          aria-label={messages.shell.storiesTitle}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              scroll(event.key === 'ArrowLeft' ? -1 : 1);
            }
          }}
          onPointerDown={(event) => {
            if (event.pointerType !== 'mouse' || event.button !== 0) return;
            suppressClick.current = false;
            drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
          }}
          onPointerMove={(event) => {
            const state = drag.current;
            if (!state) return;
            if (Math.abs(event.clientX - state.x) > 6) {
              state.moved = true;
              event.currentTarget.classList.add('is-dragging');
              event.currentTarget.setPointerCapture(event.pointerId);
              event.currentTarget.scrollLeft = state.left - (event.clientX - state.x);
            }
          }}
          onPointerUp={(event) => {
            suppressClick.current = drag.current?.moved ?? false;
            drag.current = null;
            event.currentTarget.classList.remove('is-dragging');
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId);
          }}
          onPointerCancel={(event) => {
            drag.current = null;
            suppressClick.current = false;
            event.currentTarget.classList.remove('is-dragging');
          }}
          onPointerLeave={() => {
            if (!drag.current?.moved) drag.current = null;
          }}
          onDragStart={(event) => event.preventDefault()}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail !== 0) {
              event.preventDefault();
              event.stopPropagation();
              suppressClick.current = false;
            }
          }}
        >
          <label className={`story story--create${atLimit ? ' is-disabled' : ''}`}>
            <span className="story--create__avatar">
              {user.profile.avatarUrl ? (
                <img src={user.profile.avatarUrl} alt="" />
              ) : (
                <span aria-hidden="true">{initial}</span>
              )}
              {atLimit ? null : (
                <span className="story--create__badge">
                  <IconPlus size={14} />
                </span>
              )}
            </span>
            <span className="story--create__label">
              {uploading ? messages.feed.storyUploading : messages.shell.addStory}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,video/mp4,video/quicktime,video/x-flv,.jpg,.jpeg,.png,.mp4,.mov,.flv"
              disabled={uploading || atLimit}
              aria-label={messages.shell.addStory}
              aria-disabled={atLimit}
              suppressHydrationWarning
              onChange={onPick}
            />
          </label>

          {rings.map((ring) => {
            return (
              <Link
                key={ring.author.userId}
                className={`story${ring.viewedByViewer ? ' is-seen' : ''}`}
                href={storyPath(locale, ring.startPublicId)}
              >
                <span className="story__preview">
                  <img src={ring.previewUrl} alt="" loading="lazy" />
                  {ring.storyCount > 1 ? (
                    <span className="story__count">{ring.storyCount}</span>
                  ) : null}
                </span>
                <span className="story__author">
                  <span>{ring.author.displayName}</span>
                </span>
              </Link>
            );
          })}
        </div>
        <button
          type="button"
          className="stories__arrow"
          aria-label={railLabels[1]}
          onClick={() => scroll(1)}
        >
          ›
        </button>
      </div>
      <UploadGuidance kind="story" locale={locale} />
      {atLimit ? (
        <p className="stories__limit" role="status">
          {messages.feed.storyLimitReached}
        </p>
      ) : null}
    </section>
  );
}
