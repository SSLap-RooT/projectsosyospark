'use client';

import type {
  EligibleEvent,
  Post,
  PostEligibilityResponse,
  SessionUser,
} from '@sosyospark/contracts';
import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { IconClose } from '../../components/icons';
import { EmptyBlock, InlineAlert } from '../../components/ui';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { createPost, fetchPostEligibility, uploadPostMedia } from './feed-api';
import { PostComposer } from './post-composer';
import { InterestPostPicker } from './interest-post-picker';
import { ShareKindPicker, shareKindCopy } from './share-kind-picker';
import { NewsComposer } from '../news/news-composer';

interface ComposeOptions {
  kind?: 'news' | 'free' | 'events';
  eventPublicId?: string;
  repostOfPublicId?: string;
  onCreated?: (post: Post) => void;
}

interface ComposeContextValue {
  openCompose: (options?: ComposeOptions) => void;
  closeCompose: () => void;
}

const ComposeContext = createContext<ComposeContextValue | null>(null);

export function useCompose() {
  return useContext(ComposeContext);
}

export function ComposeProvider({
  messages,
  locale,
  user,
  children,
}: {
  messages: Messages;
  locale: Locale;
  user?: SessionUser | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ComposeOptions>({});

  const openCompose = useCallback((next?: ComposeOptions) => {
    setOptions(next ?? {});
    setOpen(true);
  }, []);

  const closeCompose = useCallback(() => {
    setOpen(false);
    setOptions({});
    // Allow the same notification link to reopen My reports after the panel is dismissed.
    if (window.location.hash === '#news-composer' || window.location.hash === '#event-composer') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncHash = () => {
      if (window.location.hash === '#composer') {
        openCompose();
      } else if (window.location.hash === '#news-composer') {
        openCompose({ kind: 'news' });
      } else if (window.location.hash === '#event-composer') {
        openCompose({ kind: 'events' });
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [openCompose]);

  const value = useMemo(() => ({ openCompose, closeCompose }), [closeCompose, openCompose]);

  return (
    <ComposeContext.Provider value={value}>
      {children}
      {open && user ? (
        <ComposeSheet
          messages={messages}
          locale={locale}
          user={user}
          onClose={closeCompose}
          {...(options.kind ? { initialKind: options.kind } : {})}
          {...(options.eventPublicId ? { initialEventPublicId: options.eventPublicId } : {})}
          {...(options.repostOfPublicId ? { repostOfPublicId: options.repostOfPublicId } : {})}
          {...(options.onCreated ? { onCreated: options.onCreated } : {})}
        />
      ) : null}
    </ComposeContext.Provider>
  );
}

function quotaLabel(template: string, remaining: number, max: number) {
  return template.replace('{remaining}', String(remaining)).replace('{max}', String(max));
}

function eventDate(locale: Locale, endsAt: string) {
  const localeName = locale === 'tr' ? 'tr-TR' : locale === 'de' ? 'de-DE' : 'en-US';
  return new Intl.DateTimeFormat(localeName, { day: 'numeric', month: 'short' }).format(
    new Date(endsAt),
  );
}

function ComposeSheet({
  messages,
  locale,
  user,
  initialEventPublicId,
  initialKind,
  repostOfPublicId,
  onCreated,
  onClose,
}: {
  messages: Messages;
  locale: Locale;
  user: SessionUser;
  initialEventPublicId?: string;
  initialKind?: 'news' | 'free' | 'events';
  repostOfPublicId?: string;
  onCreated?: (post: Post) => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<'choose' | 'free' | 'events' | 'news'>(
    initialKind ?? (initialEventPublicId ? 'events' : 'choose'),
  );
  const requestClose = useCallback(() => {
    const value = panelRef.current?.querySelector('textarea')?.value ?? '';
    if (
      value.trim().length < 40 ||
      window.confirm(
        'Metnin silinecek. Kapatmak istiyor musun? İptal ederek taslağını koruyabilirsin.',
      )
    )
      onClose();
  }, [onClose]);
  const panelRef = useRef<HTMLDivElement>(null);
  const [events, setEvents] = useState<EligibleEvent[] | null>(null);
  const [selected, setSelected] = useState<EligibleEvent | null>(null);
  const [eligibility, setEligibility] = useState<PostEligibilityResponse | null>(null);
  const [selectedInterestId, setSelectedInterestId] = useState<string | null>(null);
  const [showInFeed, setShowInFeed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadEvents() {
    setLoading(true);
    setError(null);
    try {
      const eligibility = await fetchPostEligibility();
      setEligibility(eligibility);
      setSelectedInterestId(null);
      setEvents(eligibility.events);
      const preselected = eligibility.events.find(
        (event) => event.publicId === initialEventPublicId,
      );
      setSelected(preselected ?? null);
      setShowInFeed(false);
    } catch {
      setEvents([]);
      setError(messages.feed.loadError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEventPublicId]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]',
        ) ?? [],
      ).filter((el) => el.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first) {
        event.preventDefault();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panelRef.current)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === panelRef.current)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', handleKey);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [requestClose]);

  const feedAvailable = (selected?.remainingFeedPosts ?? 0) > 0;
  const selectedInterest = eligibility?.interests.find(
    (interest) => interest.publicId === selectedInterestId,
  );

  function finish(post: Post) {
    onCreated?.(post);
    onClose();
    if (window.location.hash === '#composer' || window.location.hash === '#news-composer') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  return (
    <div className="compose-sheet" role="dialog" aria-modal="true" aria-labelledby="compose-title">
      <button
        type="button"
        className="compose-sheet__backdrop"
        aria-label={messages.closeLabel}
        onClick={requestClose}
      />
      <div className="compose-sheet__panel" ref={panelRef} tabIndex={-1}>
        <span id="compose-title" className="ss-sr-only">
          {messages.feed.composeTitle}
        </span>
        <header className="compose-sheet__head">
          {selected || selectedInterest || stage !== 'choose' ? (
            <button
              type="button"
              className="ss-button ss-button--ghost"
              onClick={() => {
                if (!selected && !selectedInterest) setStage('choose');
                setSelected(null);
                setSelectedInterestId(null);
              }}
            >
              {selected
                ? messages.feed.composeBack
                : selectedInterest
                  ? shareKindCopy[locale].changeInterest
                  : shareKindCopy[locale].back}
            </button>
          ) : (
            <h2>{messages.feed.composeTitle}</h2>
          )}
          <button
            type="button"
            className="compose-sheet__close"
            aria-label={messages.closeLabel}
            onClick={requestClose}
          >
            <IconClose size={20} />
          </button>
        </header>

        {stage === 'news' ? <NewsComposer locale={locale} onCreated={finish} /> : null}
        {loading && stage !== 'news' ? (
          <p className="compose-sheet__hint">{messages.feed.checkingBody}</p>
        ) : null}
        {error && stage !== 'news' ? (
          <InlineAlert>
            {error}
            <button
              type="button"
              className="ss-button ss-button--ghost"
              onClick={() => void loadEvents()}
            >
              {locale === 'tr'
                ? 'Yeniden dene'
                : locale === 'de'
                  ? 'Erneut versuchen'
                  : 'Try again'}
            </button>
          </InlineAlert>
        ) : null}

        {!loading &&
        !error &&
        eligibility &&
        stage === 'choose' &&
        !selected &&
        !selectedInterest ? (
          <ShareKindPicker
            locale={locale}
            quota={quotaLabel(
              messages.feed.composeRemainingInterestPosts,
              Math.max(0, eligibility.interestPostsDailyLimit - eligibility.interestPostsToday),
              eligibility.interestPostsDailyLimit,
            )}
            onSelect={setStage}
          />
        ) : null}

        {!loading && !error && eligibility && stage === 'free' && !selected && !selectedInterest ? (
          <InterestPostPicker
            eligibility={eligibility}
            locale={locale}
            messages={messages}
            onSelect={setSelectedInterestId}
            onManage={onClose}
            compactList
          />
        ) : null}

        {!loading &&
        !error &&
        events &&
        events.length === 0 &&
        stage === 'events' &&
        !selected &&
        !selectedInterest ? (
          <EmptyBlock
            title={messages.feed.composeEmptyTitle}
            description={shareKindCopy[locale].empty}
            actions={
              <Link
                className="ss-button ss-button--secondary ss-button--sm"
                href={authPath(locale, 'events')}
                onClick={requestClose}
              >
                {messages.feed.lockedCta}
              </Link>
            }
          />
        ) : null}

        {!loading &&
        !error &&
        stage === 'events' &&
        events &&
        events.length > 0 &&
        !selected &&
        !selectedInterest ? (
          <div className="compose-sheet__events">
            <p className="compose-sheet__hint">{messages.feed.composeSelectEvent}</p>
            <ul>
              {events.map((event) => (
                <li key={event.publicId}>
                  <button
                    type="button"
                    className="compose-event"
                    onClick={() => {
                      setSelected(event);
                      setShowInFeed(false);
                    }}
                  >
                    <span className="compose-event__thumb">
                      <img
                        src={`/api/v1/events/${encodeURIComponent(event.slug)}/cover`}
                        alt=""
                        onError={(image) => image.currentTarget.remove()}
                      />
                    </span>
                    <span className="compose-event__copy">
                      <strong>{event.title}</strong>
                      <span>
                        {eventDate(locale, event.endsAt)} ·{' '}
                        {quotaLabel(
                          messages.feed.composeRemainingPosts,
                          event.remainingPosts,
                          event.maxPosts,
                        )}
                      </span>
                      <span>
                        {quotaLabel(
                          messages.feed.composeRemainingFeed,
                          event.remainingFeedPosts,
                          event.maxFeedPosts,
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="compose-sheet__hint">{messages.feed.composeWindowHint}</p>
          </div>
        ) : null}

        {selected ? (
          <div className="compose-sheet__composer">
            <div className="compose-sheet__event-meta">
              <h2>{selected.title}</h2>
              <small>
                Son paylaşım ·{' '}
                {new Date(selected.postingClosesAt).toLocaleString(locale, {
                  timeZone: 'Europe/Istanbul',
                })}{' '}
                (Türkiye)
              </small>
              <p>
                {quotaLabel(
                  messages.feed.composeRemainingPosts,
                  selected.remainingPosts,
                  selected.maxPosts,
                )}
              </p>
              <p>
                {quotaLabel(
                  messages.feed.composeRemainingFeed,
                  selected.remainingFeedPosts,
                  selected.maxFeedPosts,
                )}
              </p>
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
              placeholder={messages.feed.composePlaceholder}
              extra={
                <label className={`compose-sheet__feed${feedAvailable ? '' : ' is-disabled'}`}>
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
                  ...(repostOfPublicId ? { repostOfPublicId } : {}),
                  ...(input.poll ? { poll: input.poll } : {}),
                });
                finish(post);
              }}
            />
          </div>
        ) : null}
        {selectedInterest ? (
          <div className="compose-sheet__composer">
            <div className="compose-sheet__event-meta">
              <h2>{selectedInterest.name}</h2>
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
              placeholder={messages.feed.composeInterestPlaceholder}
              uploadMedia={(file) => uploadPostMedia(file)}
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
                  ...(repostOfPublicId ? { repostOfPublicId } : {}),
                });
                finish(post);
              }}
            />
          </div>
        ) : null}
        <span className="ss-sr-only">{locale}</span>
      </div>
    </div>
  );
}
