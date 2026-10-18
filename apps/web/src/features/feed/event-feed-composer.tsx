'use client';

import type { Post, PostEligibilityResponse, SessionUser } from '@sosyospark/contracts';
import Link from 'next/link';
import { InlineAlert, RetryButton, UserAvatar } from '../../components/ui';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { useCompose } from './compose-sheet';
import { ShareKindPicker } from './share-kind-picker';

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
  const quota = eligibility
    ? messages.feed.composeRemainingInterestPosts
        .replace(
          '{remaining}',
          String(Math.max(0, eligibility.interestPostsDailyLimit - eligibility.interestPostsToday)),
        )
        .replace('{max}', String(eligibility.interestPostsDailyLimit))
    : '';
  return (
    <section className="event-feed-composer" id="composer" aria-label={messages.feed.composeTitle}>
      <div className="event-feed-composer__prompt">
        <UserAvatar name={user.profile.displayName} src={user.profile.avatarUrl} size="md" />
        <span>{messages.feed.composerOpen}</span>
      </div>
      {loading ? <p className="event-feed-composer__status">{messages.feed.checkingBody}</p> : null}
      {error ? (
        <div className="event-feed-composer__error">
          <InlineAlert>{error}</InlineAlert>
          <RetryButton label={messages.shell.retry} onClick={onRetry} />
        </div>
      ) : null}
      {compose ? (
        <ShareKindPicker
          locale={locale}
          quota=""
          onSelect={(kind) =>
            compose.openCompose({
              kind,
              onCreated: (post) => {
                void onCreated(post);
              },
            })
          }
        />
      ) : null}
      <div className="event-feed-composer__selected-bar">
        <span role="status">{quota}</span>
        <Link className="interest-picker__manage" href={authPath(locale, 'interestSettings')}>
          {messages.feed.composeManageInterests}
        </Link>
      </div>
    </section>
  );
}
