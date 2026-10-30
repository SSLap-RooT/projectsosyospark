'use client';

import type { Post, PostEligibilityResponse, SessionUser } from '@sosyospark/contracts';
import { InlineAlert, RetryButton } from '../../components/ui';
import { IconImage, IconMapPin, IconUsers } from '../../components/icons';
import type { Locale, Messages } from '../locale';
import { useCompose } from './compose-sheet';

export function EventFeedComposer({
  messages,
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
  return (
    <section className="event-feed-composer" id="composer" aria-label={messages.feed.composeTitle}>
      <div className="event-feed-composer__head">
        <h2>{messages.feed.composeTitle}</h2>
      </div>
      <button
        type="button"
        className="event-feed-composer__open"
        aria-label={messages.feed.composerOpen}
        disabled={!compose}
        onClick={() =>
          compose?.openCompose({
            onCreated: (post) => {
              void onCreated(post);
            },
          })
        }
      >
        <span className="event-feed-composer__prompt">
          <span>{messages.feed.composerOpen}</span>
        </span>
        <span className="event-feed-composer__footer" aria-hidden="true">
          <span className="event-feed-composer__tools">
            <IconImage size={22} />
            <IconUsers size={22} />
            <IconMapPin size={22} />
          </span>
          <span className="event-feed-composer__send">{messages.mobileNav.create}</span>
        </span>
      </button>
      {loading ? <p className="event-feed-composer__status">{messages.feed.checkingBody}</p> : null}
      {error ? (
        <div className="event-feed-composer__error">
          <InlineAlert>{error}</InlineAlert>
          <RetryButton label={messages.shell.retry} onClick={onRetry} />
        </div>
      ) : null}
    </section>
  );
}
