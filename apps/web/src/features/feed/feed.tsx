'use client';
import { TodayPlan } from './today-plan';

import { useBenefits } from '../premium/benefits-context';
import { WeeklyStrip } from '../neighborhoods/weekly';
import { MobileNeighborhoodCards } from '../shell/right-rail';
import { acquireRealtimeStream } from '../messages/realtime-stream';

import {
  MAX_ACTIVE_STORIES,
  STORY_VIDEO_MAX_SECONDS,
  type FeedResponse,
  type PostEligibilityResponse,
  type SessionUser,
  type SponsoredFeedItem,
  type Story,
  type StoryQuota,
} from '@sosyospark/contracts';
import { useEffect, useState, type ChangeEvent } from 'react';
import { IconMapPin } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  PostSkeleton,
  RetryButton,
} from '../../components/ui';
import type { Locale, Messages } from '../locale';
import { compressVideoForUpload } from '../uploads/compress-video';
import { formatUploadSize, getUploadPolicy } from '../uploads/upload-guidance';
import { resolveUploadMime } from '../uploads/upload-mime';
import {
  createStory,
  deletePost,
  fetchFeed,
  fetchPostEligibility,
  fetchStories,
  FeedApiError,
  uploadStoryMedia,
} from './feed-api';
import { AdBanner, AdSlotPreview } from '../ads/ad-banner';
import { fetchRailAds } from '../ads/ads-placement-api';
import { fillRailAdSlots, interleaveFeedAds, organicFeedItems } from '../ads/ads-placement';
import { PostCard } from './post-card';
import { EventFeedComposer } from './event-feed-composer';
import { StoryStrip } from './story-strip';
import { StoryComposer } from './story-composer';

type FeedItem = NonNullable<FeedResponse['items']>[number];

/**
 * Seçilen dosya bir videosa HTML5 video elementiyle süresini okur.
 * Süre okunamazsa null döner; bu durumda sunucu doğrulamasına bırakılır.
 */
function readPickedVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const finish = (duration: number | null) => {
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      finish(duration);
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

function toItems(feed: FeedResponse): FeedItem[] {
  const postItems: FeedItem[] = feed.posts.map((post) => ({ type: 'post' as const, post }));
  if (!feed.items || feed.items.length === 0) {
    return postItems;
  }
  const hasPostsInItems = feed.items.some((it) => it.type === 'post');
  if (hasPostsInItems) {
    return feed.items;
  }
  return [...postItems, ...feed.items];
}

export function FeedExperience({
  messages,
  locale,
  user,
}: {
  messages: Messages;
  locale: Locale;
  user: SessionUser;
}) {
  const premium = useBenefits(user.premium);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [storyQuota, setStoryQuota] = useState<StoryQuota>({
    activeCount: 0,
    maxActive: MAX_ACTIVE_STORIES,
    dailyCount: 0,
    dailyLimit: 2,
  });
  const [storyUploading, setStoryUploading] = useState(false);
  const [storyError, setStoryError] = useState<string | null>(null);
  const [storyDraft, setStoryDraft] = useState<File | null>(null);
  const [eligibility, setEligibility] = useState<PostEligibilityResponse | null>(null);
  const [eligibilityLoading, setEligibilityLoading] = useState(true);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);
  const [railAds, setRailAds] = useState<SponsoredFeedItem[]>([]);

  useEffect(() => {
    const refreshInterests = () => {
      void refreshFeed();
      void loadEligibility();
    };
    window.addEventListener('member-interests-updated', refreshInterests);
    return () => window.removeEventListener('member-interests-updated', refreshInterests);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadStories(true);
    void loadEligibility();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    premium.dailyStoryLimit,
    premium.isPremium,
    premium.standardInterestPostDailyLimit,
    premium.premiumInterestPostDailyLimit,
  ]);

  useEffect(() => {
    if (premium.adFree) {
      setRailAds([]);
      return;
    }
    let active = true;
    void fetchRailAds()
      .then((ads) => {
        if (active) setRailAds(ads);
      })
      .catch(() => {
        if (active) setRailAds([]);
      });
    return () => {
      active = false;
    };
  }, [premium.adFree]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const stream = acquireRealtimeStream();
    stream.addEventListener('stories.invalidated', () => {
      void loadStories(true);
    });
    stream.addEventListener('feed.invalidated', () => {
      void fetchFeed(undefined, { force: true })
        .then((feed) => {
          setItems(toItems(feed));
          setNextCursor(feed.nextCursor);
        })
        .catch(() => undefined);
    });
    return () => stream.close();
  }, []);

  async function loadFeed() {
    setLoading(true);
    setError(null);
    try {
      const feed = await fetchFeed();
      setItems(toItems(feed));
      setNextCursor(feed.nextCursor);
    } catch {
      setError(messages.feed.loadError);
    } finally {
      setLoading(false);
    }
  }

  async function loadStories(force = false) {
    try {
      const result = await fetchStories({ force });
      setStories(result.stories);
      if (result.quota) setStoryQuota(result.quota);
    } catch {
      setStories([]);
    }
  }

  async function loadEligibility() {
    setEligibilityLoading(true);
    setEligibilityError(null);
    try {
      setEligibility(await fetchPostEligibility());
    } catch {
      setEligibilityError(messages.feed.loadError);
    } finally {
      setEligibilityLoading(false);
    }
  }

  async function refreshFeed() {
    try {
      const feed = await fetchFeed(undefined, { force: true });
      setItems(toItems(feed));
      setNextCursor(feed.nextCursor);
      setError(null);
    } catch {
      setError(messages.feed.loadError);
    }
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const feed = await fetchFeed(nextCursor);
      setItems((current) => [...current, ...toItems(feed)]);
      setNextCursor(feed.nextCursor);
    } catch {
      setError(messages.feed.loadError);
    } finally {
      setLoadingMore(false);
    }
  }

  async function onStoryPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (
      !file ||
      storyUploading ||
      storyQuota.dailyCount >= storyQuota.dailyLimit ||
      storyQuota.activeCount >= storyQuota.maxActive
    )
      return;
    // Android galerisi boş veya `image/jpg` bir tür gönderebilir; video mu
    // görsel mi olduğu dosyanın kendisinden çözümlenir.
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const mimeType = resolveUploadMime(file, head);
    const isVideo = mimeType !== null && mimeType.startsWith('video/');
    let limit: number | null = null;
    try {
      const policy = await getUploadPolicy();
      limit = isVideo ? policy.videoMaxBytes : policy.imageMaxBytes;
    } catch {
      limit = null;
    }
    if (limit !== null && file.size > limit) {
      setStoryError(messages.feed.fileTooLarge.replace('{size}', formatUploadSize(limit, locale)));
      return;
    }
    if (isVideo) {
      const duration = await readPickedVideoDuration(file);
      if (duration !== null && duration > STORY_VIDEO_MAX_SECONDS) {
        setStoryError(messages.feed.storyVideoTooLong);
        return;
      }
    }
    setStoryError(null);
    setStoryDraft(file);
  }

  async function publishStory(text: string) {
    const file = storyDraft;
    if (!file || storyUploading) return;
    setStoryUploading(true);
    setStoryError(null);
    try {
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const mimeType = resolveUploadMime(file, head);
      const picked =
        mimeType !== null && mimeType.startsWith('video/')
          ? (await compressVideoForUpload(file, STORY_VIDEO_MAX_SECONDS)).file
          : file;
      const upload = await uploadStoryMedia(picked);
      await createStory(upload.mediaToken, text);
      setStoryDraft(null);
      await loadStories(true);
    } catch (error) {
      if (error instanceof FeedApiError && error.code === 'STORY_LIMIT_REACHED') {
        setStoryError(messages.feed.storyLimitReached);
        await loadStories(true);
      } else {
        setStoryError(messages.feed.mediaError);
      }
    } finally {
      setStoryUploading(false);
    }
  }

  async function removePost(publicId: string) {
    const previous = items;
    setItems((current) =>
      current.filter((item) => item.type !== 'post' || item.post.publicId !== publicId),
    );
    try {
      await deletePost(publicId);
    } catch {
      setItems(previous);
      setError(messages.feed.deleteError);
    }
  }

  const location = user.location;
  const scopeLabel = location ? `${location.provinceName} · ${location.districtName}` : '';
  const mobileSlots = premium.adFree
    ? []
    : fillRailAdSlots(railAds).filter(
        (slot) => slot.kind === 'ad' || organicFeedItems(items).length > 0,
      );

  return (
    <div className="feed">
      <div className="feed__scopebar">
        <h1 className="ss-head__title">{messages.feed.title}</h1>
        {scopeLabel ? (
          <span className="feed__scope">
            <IconMapPin size={16} />
            {scopeLabel}
          </span>
        ) : null}
      </div>

      <TodayPlan locale={locale} />
      <StoryStrip
        messages={messages}
        locale={locale}
        stories={stories}
        user={user}
        uploading={storyUploading}
        activeCount={storyQuota.activeCount}
        dailyLimitReached={storyQuota.dailyCount >= storyQuota.dailyLimit}
        maxActive={storyQuota.maxActive}
        onPick={(event) => void onStoryPick(event)}
      />
      {storyError ? <InlineAlert>{storyError}</InlineAlert> : null}
      {storyDraft ? (
        <StoryComposer
          file={storyDraft}
          locale={locale}
          messages={messages}
          pending={storyUploading}
          error={storyError}
          onClose={() => {
            setStoryDraft(null);
            setStoryError(null);
          }}
          onPublish={publishStory}
        />
      ) : null}

      <WeeklyStrip locale={locale} />
      <EventFeedComposer
        messages={messages}
        locale={locale}
        user={user}
        eligibility={eligibility}
        loading={eligibilityLoading}
        error={eligibilityError}
        onRetry={() => void loadEligibility()}
        onCreated={async () => {
          await Promise.all([refreshFeed(), loadEligibility()]);
        }}
      />

      <MobileNeighborhoodCards messages={messages} locale={locale} />
      {loading ? (
        <div className="feed__list" aria-label={messages.feed.loading}>
          <PostSkeleton />
          <PostSkeleton />
        </div>
      ) : null}

      {error && !loading ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void loadFeed()} />}
        />
      ) : null}

      {!loading && !error && organicFeedItems(items).length === 0 ? (
        <EmptyBlock
          title={messages.emptyFeedTitle}
          description={
            eligibility?.canPost
              ? messages.feed.emptyDescription
              : messages.feed.emptyDescriptionLocked
          }
        />
      ) : null}

      <div className="feed__list">
        {interleaveFeedAds(organicFeedItems(items), mobileSlots).map((entry) =>
          entry.kind === 'ad' ? (
            <div key={`mobile-${entry.ad.publicId}`} className="feed-ads">
              <AdBanner item={entry.ad} messages={messages} locale={locale} surface="feed" />
            </div>
          ) : entry.kind === 'preview' ? (
            <div key={`mobile-preview-${entry.slot}`} className="feed-ads">
              <AdSlotPreview slot={entry.slot} messages={messages} locale={locale} />
            </div>
          ) : entry.item.type === 'post' ? (
            <PostCard
              key={entry.item.post.publicId}
              post={entry.item.post}
              messages={messages}
              locale={locale}
              onDeleted={(publicId) => void removePost(publicId)}
            />
          ) : null,
        )}
      </div>

      {nextCursor ? (
        <div className="feed__more">
          <button
            type="button"
            className="ss-button ss-button--secondary ss-btn-pill"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? messages.feed.loadingMore : messages.feed.loadMore}
          </button>
        </div>
      ) : null}
    </div>
  );
}
