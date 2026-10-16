'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import {
  MAX_ACTIVE_STORIES,
  groupStoriesIntoRings,
  type SessionUser,
  type Story,
} from '@sosyospark/contracts';
import Link from 'next/link';
import type { ChangeEvent } from 'react';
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
      <div className="stories__track ss-scroll-x">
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
          const own = ring.author.userId === user.id;
          const avatar = own && user.profile.avatarUrl ? user.profile.avatarUrl : null;
          return (
            <Link
              key={ring.author.userId}
              className={`story${ring.viewedByViewer ? ' is-seen' : ''}`}
              href={storyPath(locale, ring.startPublicId)}
            >
              <img src={ring.previewUrl} alt="" loading="lazy" />
              <span className="story__author">
                <span className="story__ring">
                  {avatar ? (
                    <img src={avatar} alt="" />
                  ) : (
                    ring.author.displayName.slice(0, 1).toUpperCase()
                  )}
                  {ring.storyCount > 1 ? (
                    <span className="story__count">{ring.storyCount}</span>
                  ) : null}
                </span>
                <span>{ring.author.displayName}</span>
              </span>
            </Link>
          );
        })}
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
