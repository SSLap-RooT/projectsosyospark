'use client';

import type { Post } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { EmptyBlock, ErrorBlock, PostSkeleton, RetryButton } from '../../components/ui';
import type { Locale, Messages } from '../locale';
import { deletePost, fetchProfilePosts } from './feed-api';
import { PostCard } from './post-card';

export function ProfilePosts({
  username,
  messages,
  locale,
  emptyTitle,
  emptyDescription,
}: {
  username: string;
  messages: Messages;
  locale: Locale;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  async function load() {
    setError(null);
    setPosts(null);
    try {
      const feed = await fetchProfilePosts(username);
      setPosts(feed.posts);
      setNextCursor(feed.nextCursor);
    } catch {
      setPosts([]);
      setError(messages.feed.loadError);
    }
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const feed = await fetchProfilePosts(username, nextCursor);
      setPosts((current) => [...(current ?? []), ...feed.posts]);
      setNextCursor(feed.nextCursor);
    } catch {
      setError(messages.feed.loadError);
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  if (posts === null) {
    return (
      <div className="feed__list" aria-label={messages.feed.loading}>
        <PostSkeleton />
        <PostSkeleton />
      </div>
    );
  }

  if (error && posts.length === 0) {
    return (
      <ErrorBlock
        title={messages.shell.errorTitle}
        description={error}
        actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
      />
    );
  }

  if (posts.length === 0) {
    return <EmptyBlock title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="feed__list">
      {posts.map((post) => (
        <PostCard
          key={post.publicId}
          post={post}
          messages={messages}
          locale={locale}
          onDeleted={(publicId) => {
            setPosts((current) => (current ?? []).filter((item) => item.publicId !== publicId));
            void deletePost(publicId).catch(() => undefined);
          }}
        />
      ))}
      {nextCursor ? (
        <button
          type="button"
          className="ss-button ss-button--secondary ss-button--sm"
          disabled={loadingMore}
          onClick={() => void loadMore()}
        >
          {loadingMore ? messages.feed.loadingMore : messages.feed.loadMore}
        </button>
      ) : null}
    </div>
  );
}
