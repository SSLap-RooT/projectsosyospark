'use client';

import type { Post } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { IconArrowLeft } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  PageHeader,
  PostSkeleton,
  RetryButton,
} from '../../components/ui';
import type { Locale, Messages } from '../locale';
import { FeedApiError, deletePost, fetchPost } from './feed-api';
import { PostCard } from './post-card';

/**
 * Single-post surface used by notification deep links and shared post URLs.
 * Visibility still follows ViewerScope — out-of-scope posts render as not found.
 */
export function PostDetailPage({
  publicId,
  locale,
  messages,
  backHref,
}: {
  publicId: string;
  locale: Locale;
  messages: Messages;
  backHref: string;
}) {
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setPost(await fetchPost(publicId));
    } catch (err) {
      setPost(null);
      if (err instanceof FeedApiError && (err.status === 404 || err.code === 'POST_NOT_FOUND')) {
        setNotFound(true);
      } else {
        setError(messages.feed.loadError);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicId]);

  return (
    <PageContainer>
      <PageHeader
        title={messages.feed.postDetailTitle}
        back={{ href: backHref, label: messages.shell.back }}
      />

      {loading ? <PostSkeleton /> : null}

      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : null}

      {notFound ? (
        <EmptyBlock
          title={messages.feed.postNotFound}
          description={messages.feed.postNotFoundLead}
          actions={
            <Link className="ss-button ss-button--secondary ss-button--sm" href={backHref}>
              <IconArrowLeft size={16} />
              {messages.shell.back}
            </Link>
          }
        />
      ) : null}

      {post && !loading ? (
        <PostCard
          post={post}
          messages={messages}
          locale={locale}
          onDeleted={(publicId) => {
            setPost(null);
            setNotFound(true);
            void deletePost(publicId).catch(() => undefined);
          }}
        />
      ) : null}
    </PageContainer>
  );
}
