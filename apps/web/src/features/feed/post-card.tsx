'use client';

import { newsPostParts, type Post, type PostComment } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  IconCalendar,
  IconBuilding,
  IconComment,
  IconFlag,
  IconGroups,
  IconHeart,
  IconLock,
  IconMapPin,
  IconRepost,
  IconSend,
  IconTrash,
  IconUsers,
} from '../../components/icons';
import { formatRelative } from '../../components/format';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ActionMenu, InlineAlert, UserAvatar } from '../../components/ui';
import { eventPath, organizationPath, postPath, publicUserPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { ReportDialog } from '../moderation/report-dialog';
import { BookmarkButton } from '../saved/bookmark-button';
import { useCompose } from './compose-sheet';
import { ExternalShareDialog } from './external-share-dialog';
import { SOCIAL_EMOJIS } from '../../components/emoji-options';
import { PostLikesDialog } from './post-likes-dialog';
import { newsCopy } from '../news/news-copy';
import {
  createPostComment,
  deletePostComment,
  fetchPostComments,
  likePost,
  openPostToMembers,
  unlikePost,
  updatePostComment,
} from './feed-api';

export interface PostCardProps {
  post: Post;
  messages: Messages;
  locale: Locale;
  /** Rendered above the header, e.g. group name for group feeds. */
  context?: ReactNode;
  /** Controls the external sharing action; existing callers retain this prop name. */
  allowRepost?: boolean;
  onDeleted?: (publicId: string) => void;
  /** Hide like/comment/bookmark when the viewer cannot use member social APIs. */
  interactive?: boolean;
}

/**
 * One post surface for the city feed, profile timelines and group feeds so the
 * social language never diverges between them.
 */
export function PostCard({
  post,
  messages,
  locale,
  context,
  allowRepost = true,
  onDeleted,
  interactive = true,
}: PostCardProps) {
  const [current, setCurrent] = useState(post);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentsCursor, setCommentsCursor] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const compose = useCompose();
  const [shareOpen, setShareOpen] = useState(false);
  const [commentEmojiOpen, setCommentEmojiOpen] = useState(false);
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const audience = {
    tr: {
      label: 'Herkese açık yap',
      title: 'Gönderi tüm üyelere açılsın mı?',
      detail:
        'Tüm şehirlerdeki oturum açmış kullanıcılar bu gönderiyi görebilecek. İlgi alanı şartı aranmayacak. Bu işlem geri alınamaz.',
      badge: 'Tüm üyeler',
    },
    en: {
      label: 'Share with all members',
      title: 'Make this post visible to all members?',
      detail:
        'Signed-in users in all cities can see this post regardless of interests. This cannot be undone.',
      badge: 'All members',
    },
    de: {
      label: 'Für alle Mitglieder freigeben',
      title: 'Diesen Beitrag für alle Mitglieder freigeben?',
      detail:
        'Angemeldete Nutzer aller Städte können diesen Beitrag unabhängig von Interessen sehen. Das lässt sich nicht rückgängig machen.',
      badge: 'Alle Mitglieder',
    },
  }[locale];
  const [confirmOpen, setConfirmOpen] = useState(false),
    [opening, setOpening] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [likesOpen, setLikesOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    type: 'post' | 'comment';
    publicId: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    setCurrent(post);
  }, [post]);

  const authorHref = current.organization
    ? organizationPath(locale, current.organization.slug)
    : publicUserPath(locale, current.author.username);
  const authorName = current.organization ? current.organization.name : current.author.displayName;
  const authorAvatar = current.organization
    ? current.organization.logoUrl
    : current.author.avatarUrl;

  async function toggleLike() {
    const previous = current;
    setCurrent({
      ...current,
      likedByViewer: !current.likedByViewer,
      likeCount: current.likedByViewer ? Math.max(current.likeCount - 1, 0) : current.likeCount + 1,
    });
    setActionError(null);
    try {
      setCurrent(
        previous.likedByViewer
          ? await unlikePost(previous.publicId)
          : await likePost(previous.publicId),
      );
    } catch {
      setCurrent(previous);
      setActionError(messages.feed.likeError);
    }
  }

  async function toggleComments() {
    if (commentsOpen) {
      setCommentsOpen(false);
      return;
    }
    setCommentsOpen(true);
    if (comments.length > 0) return;
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const result = await fetchPostComments(current.publicId);
      setComments(result.comments);
      setCommentsCursor(result.nextCursor);
    } catch {
      setCommentsError(messages.feed.commentsLoadError);
    } finally {
      setCommentsLoading(false);
    }
  }

  async function loadMoreComments() {
    if (!commentsCursor) return;
    try {
      const result = await fetchPostComments(current.publicId, commentsCursor);
      setComments((list) => [...list, ...result.comments]);
      setCommentsCursor(result.nextCursor);
    } catch {
      setCommentsError(messages.feed.commentsLoadError);
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = commentBody.trim();
    if (!body || commentSubmitting) return;
    setCommentSubmitting(true);
    setCommentsError(null);
    try {
      const result = await createPostComment(current.publicId, {
        body,
        clientMutationId: crypto.randomUUID(),
      });
      setCurrent(result.post);
      setComments((list) =>
        list.some((item) => item.publicId === result.comment.publicId)
          ? list
          : [result.comment, ...list],
      );
      setCommentBody('');
    } catch {
      setCommentsError(messages.feed.commentSubmitError);
    } finally {
      setCommentSubmitting(false);
    }
  }

  async function saveEdit(commentPublicId: string) {
    const body = editingBody.trim();
    if (!body) return;
    try {
      const updated = await updatePostComment(current.publicId, commentPublicId, { body });
      setComments((list) =>
        list.map((item) => (item.publicId === updated.publicId ? updated : item)),
      );
      setEditingId(null);
      setEditingBody('');
    } catch {
      setCommentsError(messages.feed.commentUpdateError);
    }
  }

  async function removeComment(commentPublicId: string) {
    const previousComments = comments;
    setComments((list) => list.filter((item) => item.publicId !== commentPublicId));
    try {
      setCurrent(await deletePostComment(current.publicId, commentPublicId));
    } catch {
      setComments(previousComments);
      setCommentsError(messages.feed.commentDeleteError);
    }
  }

  const scopeLabel = current.membersOnly
    ? audience.badge
    : current.visibility === 'friends'
      ? messages.feed.friendsBadge
      : current.scope === 'district'
        ? messages.feed.scopeDistrict
        : messages.feed.scopeProvince;

  const editorialSlug = current.news?.editorialSlug;
  const publicNewsHref = current.news?.publicSlug ? `/haberler/${current.news.publicSlug}` : null;
  const article = current.news ? newsPostParts(current.body, current.news.title) : null;
  const postText =
    current.body && !article ? (
      <p className="post__body">
        <MentionedText text={current.body} locale={locale} />
      </p>
    ) : null;

  return (
    <article className="post">
      {context ? <div className="post__context">{context}</div> : null}
      {current.kind === 'repost' ? (
        <div className="post__context">
          <IconRepost size={16} />
          <span>{messages.feed.repostLabel}</span>
        </div>
      ) : null}
      {current.event ? (
        <div className="post__context">
          <IconCalendar size={16} />
          <Link href={eventPath(locale, current.event.slug)}>{current.event.title}</Link>
        </div>
      ) : null}
      {current.news ? (
        <div className="post__context post__news-context">
          <span className="ss-tag post__interest-tag">
            {current.news.provinceName} ·{' '}
            {locale === 'tr' ? 'Yerel haber' : locale === 'de' ? 'Lokalnachricht' : 'Local news'}
          </span>
          {current.news.isReporter ? (
            <span
              className="ss-tag"
              title={
                locale === 'tr' ? 'Bu ilin SosyoSpark muhabiri' : 'SosyoSpark province reporter'
              }
            >
              {locale === 'tr' ? 'Muhabir' : 'Reporter'}
            </span>
          ) : null}
        </div>
      ) : null}
      {current.interest ? (
        <div className="post__context">
          <span className="ss-tag post__interest-tag">{current.interest.name}</span>
        </div>
      ) : null}

      <header className="post__head">
        <UserAvatar name={authorName} src={authorAvatar} size="md" href={authorHref} />
        <div className="post__ident">
          <div className="post__names">
            <Link className="post__author" href={authorHref}>
              {authorName}
            </Link>
            {current.organization ? (
              <span className="post__handle">{messages.feed.businessBadge}</span>
            ) : (
              <span className="post__handle">@{current.author.username}</span>
            )}
            {current.boosted ? (
              <span className="ss-tag ss-tag--sponsored">{messages.feed.boostedBadge}</span>
            ) : null}
          </div>
          <div className="post__meta">
            <Link className="post__time" href={postPath(locale, current.publicId)}>
              <time dateTime={current.publishedAt} suppressHydrationWarning>
                {formatRelative(current.publishedAt, locale)}
              </time>
            </Link>
            <span aria-hidden="true">·</span>
            {current.visibility === 'friends' ? <IconLock size={14} /> : <IconMapPin size={14} />}
            <span>{scopeLabel}</span>
          </div>
        </div>
        {interactive ? (
          <div className="post__tools">
            <ActionMenu
              label={messages.shell.more}
              items={[
                ...(interactive && !current.viewerCanDelete
                  ? [
                      {
                        key: 'report',
                        label: (
                          <span className="ss-cluster ss-cluster--tight">
                            <IconFlag size={16} />
                            {messages.feed.report}
                          </span>
                        ),
                        onSelect: () =>
                          setReportTarget({
                            type: 'post',
                            publicId: current.publicId,
                            label: current.organization
                              ? current.organization.name
                              : `@${current.author.username}`,
                          }),
                      },
                    ]
                  : []),
                ...(current.viewerCanDelete &&
                current.visibility === 'friends' &&
                !current.organization &&
                !current.news
                  ? [
                      {
                        key: 'open-to-members',
                        label: audience.label,
                        onSelect: () => setConfirmOpen(true),
                      },
                    ]
                  : []),
                ...(current.viewerCanDelete && !current.news
                  ? [
                      {
                        key: 'delete',
                        danger: true,
                        label: (
                          <span className="ss-cluster ss-cluster--tight">
                            <IconTrash size={16} />
                            {messages.feed.delete}
                          </span>
                        ),
                        onSelect: () => setConfirmDelete(true),
                      },
                    ]
                  : []),
                ...(current.viewerCanDelete && current.news && !editorialSlug
                  ? [
                      {
                        key: 'manage-news',
                        label: newsCopy[locale].mine,
                        onSelect: () => compose?.openCompose({ kind: 'news' }),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        ) : null}
      </header>

      {current.friendTags.length > 0 || current.businessTags.length > 0 ? (
        <div className="post__entity-tags">
          {current.friendTags.length > 0 ? (
            <span>
              <IconUsers size={15} />
              {current.friendTags.map((friend, index) => (
                <span key={friend.userId}>
                  {index > 0 ? ', ' : ''}
                  <Link href={publicUserPath(locale, friend.username)}>{friend.displayName}</Link>
                </span>
              ))}{' '}
              {messages.feed.taggedWith}
            </span>
          ) : null}
          {current.businessTags.map((business) => (
            <span key={business.publicId}>
              <IconBuilding size={15} />
              <Link href={organizationPath(locale, business.slug)}>{business.name}</Link>{' '}
              {messages.feed.taggedBusinessAt}
            </span>
          ))}
        </div>
      ) : null}

      {postText}

      {current.media.length > 0 ? (
        <div className={`post__media post__media--${Math.min(current.media.length, 4)}`}>
          {current.media.map((item) =>
            item.mediaType === 'video' ? (
              <video
                key={item.id}
                src={item.url}
                controls
                playsInline
                preload="metadata"
                className="post__video"
              />
            ) : (
              <img key={item.id} src={item.url} alt="" loading="lazy" />
            ),
          )}
        </div>
      ) : null}

      {article ? (
        <>
          <h3 className="post__headline">{article.title}</h3>
          {article.body ? (
            <p className="post__body">
              <MentionedText text={article.body} locale={locale} />
            </p>
          ) : null}
          {current.news?.imageGenerated ? (
            <p className="post__body ss-muted-text">
              {locale === 'tr'
                ? 'Yapay zekâ ile üretilen temsili görsel'
                : locale === 'de'
                  ? 'KI-generierte Illustration'
                  : 'AI-generated illustration'}
            </p>
          ) : null}
        </>
      ) : null}

      {publicNewsHref ? (
        <p className="post__body">
          <Link className="ss-link" href={publicNewsHref}>
            {newsCopy[locale].readPublicArticle}
          </Link>
        </p>
      ) : null}

      {current.originalPost ? (
        <QuotedPost post={current.originalPost} locale={locale} />
      ) : current.kind === 'repost' ? (
        <div className="post__quote post__quote--missing">{messages.feed.repostUnavailable}</div>
      ) : null}

      {interactive ? (
        <div className="post__actions">
          <button
            type="button"
            className={`post__act post__act--like${current.likedByViewer ? ' is-on' : ''}`}
            aria-pressed={current.likedByViewer}
            aria-label={current.likedByViewer ? messages.feed.unlike : messages.feed.like}
            onClick={() => void toggleLike()}
          >
            <IconHeart />
          </button>
          <button
            type="button"
            className="post__act"
            aria-label={
              locale === 'tr' ? `Beğenenler · ${current.likeCount}` : `Likes · ${current.likeCount}`
            }
            onClick={() => setLikesOpen(true)}
          >
            {current.likeCount}
          </button>
          <button
            type="button"
            className={`post__act post__act--comment${commentsOpen ? ' is-on' : ''}`}
            aria-expanded={commentsOpen}
            aria-label={messages.feed.commentsLabel}
            onClick={() => void toggleComments()}
          >
            <IconComment />
            <span>{current.commentCount}</span>
          </button>
          {allowRepost ? (
            <button
              type="button"
              className="post__act post__act--repost"
              disabled={false}
              aria-label={
                locale === 'tr'
                  ? 'Gönderiyi paylaş'
                  : locale === 'de'
                    ? 'Beitrag teilen'
                    : 'Share post'
              }
              onClick={() => setShareOpen(true)}
            >
              <IconRepost />
            </button>
          ) : null}
          <BookmarkButton
            entityType="post"
            publicId={current.publicId}
            messages={messages}
            compact
          />
        </div>
      ) : null}

      {actionError ? (
        <div style={{ padding: '0 1rem 0.75rem' }}>
          <InlineAlert>{actionError}</InlineAlert>
        </div>
      ) : null}

      {interactive && commentsOpen ? (
        <section className="comments" aria-label={messages.feed.commentsLabel}>
          {commentsError ? <InlineAlert>{commentsError}</InlineAlert> : null}
          {commentsLoading ? (
            <p className="rail-card__empty">{messages.feed.commentsLoading}</p>
          ) : null}
          {!commentsLoading && comments.length === 0 ? (
            <p className="rail-card__empty">{messages.feed.commentsEmpty}</p>
          ) : null}
          {comments.length > 0 ? (
            <div className="comments__list">
              {comments.map((comment) => (
                <article key={comment.publicId} className="comment">
                  <UserAvatar
                    name={comment.author.displayName}
                    src={comment.author.avatarUrl}
                    size="xs"
                    href={publicUserPath(locale, comment.author.username)}
                  />
                  <div className="comment__bubble">
                    <div className="comment__head">
                      <Link
                        className="comment__author"
                        href={publicUserPath(locale, comment.author.username)}
                      >
                        {comment.author.displayName}
                      </Link>
                      <span className="comment__time" suppressHydrationWarning>
                        {formatRelative(comment.createdAt, locale)}
                      </span>
                    </div>
                    {editingId === comment.publicId ? (
                      <div className="comment__edit">
                        <textarea
                          value={editingBody}
                          maxLength={1000}
                          aria-label={messages.feed.editComment}
                          onChange={(event) => setEditingBody(event.target.value)}
                        />
                        <div className="ss-btn-row">
                          <button
                            type="button"
                            className="ss-button ss-button--primary ss-button--sm"
                            onClick={() => void saveEdit(comment.publicId)}
                          >
                            {messages.feed.saveComment}
                          </button>
                          <button
                            type="button"
                            className="ss-button ss-button--ghost ss-button--sm"
                            onClick={() => setEditingId(null)}
                          >
                            {messages.feed.cancelComment}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="comment__text">{comment.body}</p>
                    )}
                    {editingId !== comment.publicId ? (
                      <div className="comment__tools">
                        {comment.viewerCanEdit ? (
                          <button
                            type="button"
                            className="comment__tool"
                            onClick={() => {
                              setEditingId(comment.publicId);
                              setEditingBody(comment.body);
                            }}
                          >
                            {messages.feed.editComment}
                          </button>
                        ) : null}
                        {comment.viewerCanDelete ? (
                          <button
                            type="button"
                            className="comment__tool comment__tool--danger"
                            onClick={() => void removeComment(comment.publicId)}
                          >
                            {messages.feed.deleteComment}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="comment__tool"
                            onClick={() =>
                              setReportTarget({
                                type: 'comment',
                                publicId: comment.publicId,
                                label: `@${comment.author.username}`,
                              })
                            }
                          >
                            {messages.feed.report}
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
          {commentsCursor ? (
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={() => void loadMoreComments()}
            >
              {messages.feed.loadMoreComments}
            </button>
          ) : null}
          <div className="comment-entry">
            <form className="comment-form" onSubmit={submitComment}>
              <textarea
                ref={commentInput}
                rows={1}
                value={commentBody}
                maxLength={1000}
                placeholder={messages.feed.commentPlaceholder}
                aria-label={messages.feed.commentPlaceholder}
                suppressHydrationWarning
                onChange={(event) => setCommentBody(event.target.value)}
              />
              <button
                type="button"
                className="comment-form__emoji"
                aria-label={messages.feed.addEmoji}
                aria-expanded={commentEmojiOpen}
                onClick={() => setCommentEmojiOpen((open) => !open)}
              >
                ☺
              </button>
              <button
                type="submit"
                className="comment-form__send"
                disabled={commentSubmitting || commentBody.trim().length === 0}
                aria-label={messages.feed.commentSubmit}
              >
                <IconSend size={20} />
              </button>
            </form>
            {commentEmojiOpen ? (
              <div
                className="comment-form__emoji-menu"
                role="group"
                aria-label={messages.feed.addEmoji}
              >
                {SOCIAL_EMOJIS.map((emoji) => (
                  <button
                    type="button"
                    key={emoji}
                    aria-label={emoji}
                    onClick={() => {
                      const input = commentInput.current;
                      const start = input?.selectionStart ?? commentBody.length;
                      const end = input?.selectionEnd ?? start;
                      if (commentBody.length - (end - start) + emoji.length > 1000) return;
                      setCommentBody(commentBody.slice(0, start) + emoji + commentBody.slice(end));
                      setCommentEmojiOpen(false);
                      requestAnimationFrame(() => {
                        input?.focus();
                        input?.setSelectionRange(start + emoji.length, start + emoji.length);
                      });
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {shareOpen ? (
        <ExternalShareDialog
          open
          onOpenChange={setShareOpen}
          locale={locale}
          path={publicNewsHref ?? postPath(locale, current.publicId)}
        />
      ) : null}
      {likesOpen ? (
        <PostLikesDialog
          key={current.publicId}
          id={current.publicId}
          locale={locale}
          onClose={() => setLikesOpen(false)}
        />
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={audience.title}
        description={audience.detail}
        confirmLabel={audience.label}
        cancelLabel={messages.shell.cancel}
        closeLabel={messages.shell.close}
        pending={opening}
        onConfirm={() => {
          if (opening) return;
          setOpening(true);
          setActionError(null);
          void openPostToMembers(current.publicId)
            .then(setCurrent)
            .catch(() => setActionError(messages.feed.loadError))
            .finally(() => {
              setOpening(false);
              setConfirmOpen(false);
            });
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={messages.shell.deletePostTitle}
        description={messages.shell.deletePostBody}
        confirmLabel={messages.feed.delete}
        cancelLabel={messages.shell.cancel}
        closeLabel={messages.shell.close}
        danger
        pending={deleting}
        onConfirm={() => {
          setDeleting(true);
          onDeleted?.(current.publicId);
          setConfirmDelete(false);
          setDeleting(false);
        }}
      />

      {reportTarget ? (
        <ReportDialog
          open
          onOpenChange={(next) => {
            if (!next) setReportTarget(null);
          }}
          locale={locale}
          targetType={reportTarget.type}
          targetPublicId={reportTarget.publicId}
          targetLabel={reportTarget.label}
        />
      ) : null}
    </article>
  );
}

function QuotedPost({ post, locale }: { post: Post; locale: Locale }) {
  const article = post.news ? newsPostParts(post.body, post.news.title) : null;
  return (
    <div className="post__quote">
      <div className="post__quote-head">
        <UserAvatar name={post.author.displayName} src={post.author.avatarUrl} size="2xs" />
        <strong>{post.author.displayName}</strong>
        <span suppressHydrationWarning>{formatRelative(post.publishedAt, locale)}</span>
      </div>
      {!article && post.body ? <p>{post.body}</p> : null}
      {post.media.length > 0 ? (
        <div className="post__quote-media">
          {post.media
            .slice(0, 2)
            .map((item) =>
              item.mediaType === 'video' ? (
                <video
                  key={item.id}
                  src={item.url}
                  playsInline
                  preload="metadata"
                  muted
                  className="post__quote-video"
                />
              ) : (
                <img key={item.id} src={item.url} alt="" loading="lazy" />
              ),
            )}
        </div>
      ) : null}
      {article ? (
        <>
          <h3 className="post__headline">{article.title}</h3>
          {article.body ? <p>{article.body}</p> : null}
        </>
      ) : null}
    </div>
  );
}

export function PollView({
  poll,
  messages,
  onVote,
  showResults = false,
}: {
  poll: NonNullable<Post['poll']>;
  messages: Messages;
  onVote?: (optionPublicId: string) => void;
  showResults?: boolean;
}) {
  const closed = poll.closesAt ? new Date(poll.closesAt).getTime() < Date.now() : false;
  const voted = poll.viewerOptionPublicId !== null;
  const resultsVisible = showResults || voted || closed;

  return (
    <div className="poll">
      {poll.question ? <p className="poll__question">{poll.question}</p> : null}
      {poll.options.map((option) => {
        const percent =
          poll.totalVotes > 0 ? Math.round((option.voteCount / poll.totalVotes) * 100) : 0;
        return (
          <button
            key={option.publicId}
            type="button"
            className={`poll__option${option.votedByViewer ? ' is-voted' : ''}`}
            disabled={voted || closed || !onVote}
            aria-pressed={option.votedByViewer}
            onClick={() => onVote?.(option.publicId)}
          >
            <span className="poll__fill" style={{ width: `${resultsVisible ? percent : 0}%` }} />
            <span className="poll__label">{option.body}</span>
            {option.votedByViewer ? (
              <span className="poll__check">
                <IconGroups size={16} />
              </span>
            ) : null}
            {resultsVisible ? (
              <span className="poll__pct">
                {percent}%{showResults ? ` · ${option.voteCount}` : ''}
              </span>
            ) : null}
          </button>
        );
      })}
      <p className="poll__foot">
        {poll.totalVotes} {messages.feed.pollVotes}
        {closed ? ` · ${messages.feed.pollClosed}` : ''}
      </p>
    </div>
  );
}

export function MentionedText({ text, locale }: { text: string; locale: Locale }) {
  const parts = text.split(/(@[a-zA-Z0-9._-]{3,32})/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith('@') ? (
          <Link key={`${part}-${index}`} href={publicUserPath(locale, part.slice(1))}>
            {part}
          </Link>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        ),
      )}
    </>
  );
}
