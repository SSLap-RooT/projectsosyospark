'use client';

import type { Post } from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  const generation = useRef(0);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setNextCursor(null);
    setLoadingMore(false);
    setError(null);
    setPosts(null);
    try {
      const feed = await fetchProfilePosts(username);
      if (request !== generation.current) return;
      setPosts(feed.posts);
      setNextCursor(feed.nextCursor);
    } catch {
      if (request !== generation.current) return;
      setPosts([]);
      setError(messages.feed.loadError);
    }
  }, [username, messages.feed.loadError]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    const request = generation.current;
    setLoadingMore(true);
    setError(null);
    try {
      const feed = await fetchProfilePosts(username, nextCursor);
      if (request !== generation.current) return;
      setPosts((current) => [
        ...(current ?? []),
        ...feed.posts.filter(
          (post) => !(current ?? []).some((existing) => existing.publicId === post.publicId),
        ),
      ]);
      setNextCursor(feed.nextCursor);
    } catch {
      if (request === generation.current) setError(messages.feed.loadError);
    } finally {
      if (request === generation.current) setLoadingMore(false);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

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
      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : null}
      {posts.map((post) => (
        <PostCard
          key={post.publicId}
          post={post}
          messages={messages}
          locale={locale}
          onDeleted={(publicId) => {
            const request = generation.current;
            void deletePost(publicId)
              .then(() => {
                if (request === generation.current)
                  setPosts((current) =>
                    (current ?? []).filter((item) => item.publicId !== publicId),
                  );
              })
              .catch(() => {
                if (request === generation.current) setError(messages.feed.loadError);
              });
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
