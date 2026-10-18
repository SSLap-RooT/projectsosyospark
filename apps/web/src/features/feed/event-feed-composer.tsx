'use client';

import type {
  EligibleEvent,
  Post,
  PostEligibilityResponse,
  SessionUser,
} from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconCalendar, IconMegaphone } from '../../components/icons';
import { InlineAlert, RetryButton, UserAvatar } from '../../components/ui';
import type { Locale, Messages } from '../locale';
import { createPost, uploadPostMedia } from './feed-api';
import { PostComposer } from './post-composer';
import { InterestPostPicker } from './interest-post-picker';
import { useCompose } from './compose-sheet';
import { newsCopy } from '../news/news-copy';

function quotaLabel(template: string, remaining: number, max: number) {
  return template.replace('{remaining}', String(remaining)).replace('{max}', String(max));
}

function eventDate(locale: Locale, endsAt: string) {
  const localeName = locale === 'tr' ? 'tr-TR' : locale === 'de' ? 'de-DE' : 'en-US';
  return new Intl.DateTimeFormat(localeName, { day: 'numeric', month: 'short' }).format(
    new Date(endsAt),
  );
}

function EventThumb({ event }: { event: EligibleEvent }) {
  return (
    <span className="event-feed-composer__event-thumb">
      <IconCalendar size={17} />
      <img
        src={`/api/v1/events/${encodeURIComponent(event.slug)}/cover`}
        alt=""
        onError={(image) => image.currentTarget.remove()}
      />
    </span>
  );
}

export function EventFeedComposer({
  messages,
  locale,
  user,
  eligibility,
  loading,
  error,
  onRetry,
  onCreated,
}: {
  messages: Messages;
  locale: Locale;
  user: SessionUser;
  eligibility: PostEligibilityResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCreated: (post: Post) => Promise<void>;
}) {
  const compose = useCompose();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedInterestId, setSelectedInterestId] = useState<string | null>(null);
  const [showInFeed, setShowInFeed] = useState(false);
  const selected = eligibility?.events.find((event) => event.publicId === selectedId) ?? null;
  const selectedInterest =
    eligibility?.interests.find((interest) => interest.publicId === selectedInterestId) ?? null;
  const interestQuotaLeft =
    (eligibility?.interestPostsDailyLimit ?? 0) - (eligibility?.interestPostsToday ?? 0);

  useEffect(() => {
    if (selectedId && eligibility && !selected) {
      setSelectedId(null);
      setShowInFeed(false);
    }
  }, [eligibility, selected, selectedId]);

  useEffect(() => {
    if (selectedInterestId && eligibility && !selectedInterest) {
      setSelectedInterestId(null);
    }
  }, [eligibility, selectedInterest, selectedInterestId]);

  const feedAvailable = (selected?.remainingFeedPosts ?? 0) > 0;

  if (selectedInterest) {
    return (
      <section
        className="event-feed-composer"
        id="composer"
        aria-label={messages.feed.composeTitle}
      >
        <div className="event-feed-composer__selected-bar">
          <button
            type="button"
            className="event-feed-composer__back"
            onClick={() => setSelectedInterestId(null)}
          >
            {messages.feed.composeInterestBack}
          </button>
          <span>
            {quotaLabel(
              messages.feed.composeRemainingInterestPosts,
              Math.max(0, interestQuotaLeft),
              eligibility?.interestPostsDailyLimit ?? 0,
            )}
          </span>
        </div>
        <PostComposer
          locale={locale}
          messages={messages}
          viewer={{ displayName: user.profile.displayName, avatarUrl: user.profile.avatarUrl }}
          mediaLimit={user.premium.postMediaLimit}
          showAudience={false}
          allowPoll={false}
          allowEntityTags
          showToolLabels
          formId="event-feed-composer-form"
          placeholder={messages.feed.composeInterestPlaceholder}
          context={
            <>
              <strong>{user.profile.displayName}</strong>
              <span>{selectedInterest.name}</span>
            </>
          }
          onSubmit={async (input) => {
            const post = await createPost({
              scope: input.scope,
              visibility: input.visibility,
              body: input.body,
              mediaTokens: input.mediaTokens,
              friendTagUserIds: input.friendTagUserIds,
              businessTagPublicIds: input.businessTagPublicIds,
              interestPublicId: selectedInterest.publicId,
              showInFeed: true,
            });
            setSelectedInterestId(null);
            await onCreated(post);
          }}
        />
      </section>
    );
  }

  return (
    <section className="event-feed-composer" id="composer" aria-label={messages.feed.composeTitle}>
      {selected ? (
        <>
          <div className="event-feed-composer__selected-bar">
            <button
              type="button"
              className="event-feed-composer__back"
              onClick={() => {
                setSelectedId(null);
                setShowInFeed(false);
              }}
            >
              {messages.feed.composeBack}
            </button>
            <span>
              {quotaLabel(
                messages.feed.composeRemainingPosts,
                selected.remainingPosts,
                selected.maxPosts,
              )}
            </span>
          </div>
          <PostComposer
            locale={locale}
            messages={messages}
            viewer={{ displayName: user.profile.displayName, avatarUrl: user.profile.avatarUrl }}
            mediaLimit={user.premium.postMediaLimit}
            showAudience={false}
            allowPoll={false}
            allowEntityTags
            showToolLabels
            formId="event-feed-composer-form"
            placeholder={messages.feed.composePlaceholder}
            context={
              <>
                <strong>{user.profile.displayName}</strong>
                <span>{selected.title}</span>
              </>
            }
            extra={
              <label
                className={`event-feed-composer__feed-toggle${feedAvailable ? '' : ' is-disabled'}`}
              >
                <span>
                  {feedAvailable
                    ? messages.feed.composeShowInFeed
                    : messages.feed.composeFeedQuotaUsed}
                </span>
                <input
                  type="checkbox"
                  checked={feedAvailable && showInFeed}
                  disabled={!feedAvailable}
                  onChange={(event) => setShowInFeed(event.target.checked)}
                />
              </label>
            }
            uploadMedia={(file) => uploadPostMedia(file, selected.publicId)}
            onSubmit={async (input) => {
              const post = await createPost({
                scope: input.scope,
                visibility: input.visibility,
                body: input.body,
                mediaTokens: input.mediaTokens,
                friendTagUserIds: input.friendTagUserIds,
                businessTagPublicIds: input.businessTagPublicIds,
                eventPublicId: selected.publicId,
                showInFeed: feedAvailable && showInFeed,
              });
              setSelectedId(null);
              setShowInFeed(false);
              await onCreated(post);
            }}
          />
        </>
      ) : (
        <>
          <div className="event-feed-composer__prompt">
            <UserAvatar name={user.profile.displayName} src={user.profile.avatarUrl} size="md" />
            <span>{messages.feed.composerOpen}</span>
          </div>

          {loading ? (
            <p className="event-feed-composer__status">{messages.feed.checkingBody}</p>
          ) : null}
          {error ? (
            <div className="event-feed-composer__error">
              <InlineAlert>{error}</InlineAlert>
              <RetryButton label={messages.shell.retry} onClick={onRetry} />
            </div>
          ) : null}

          {!loading && !error && eligibility ? (
            <InterestPostPicker
              eligibility={eligibility}
              messages={messages}
              locale={locale}
              onSelect={setSelectedInterestId}
            />
          ) : null}

          {!loading && !error && eligibility && eligibility.events.length > 0 ? (
            <div className="event-feed-composer__events">
              <p>{messages.feed.composeSelectEvent}</p>
              <ul aria-label={messages.feed.composeSelectEvent}>
                {eligibility.events.map((event) => (
                  <li key={event.publicId}>
                    <button
                      type="button"
                      className="event-feed-composer__event"
                      onClick={() => {
                        setSelectedId(event.publicId);
                        setShowInFeed(false);
                      }}
                    >
                      <EventThumb event={event} />
                      <span className="event-feed-composer__event-copy">
                        <strong>{event.title}</strong>
                        <span>
                          {eventDate(locale, event.endsAt)} ·{' '}
                          {quotaLabel(
                            messages.feed.composeRemainingPosts,
                            event.remainingPosts,
                            event.maxPosts,
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {compose ? (
            <div className="event-feed-composer__events">
              <button
                type="button"
                className="event-feed-composer__event"
                onClick={() =>
                  compose.openCompose({
                    kind: 'news',
                    onCreated: (post) => {
                      void onCreated(post);
                    },
                  })
                }
              >
                <span className="event-feed-composer__event-thumb">
                  <IconMegaphone size={17} />
                </span>
                <span className="event-feed-composer__event-copy">
                  <strong>{newsCopy[locale].title}</strong>
                  <span>{newsCopy[locale].hint}</span>
                </span>
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
