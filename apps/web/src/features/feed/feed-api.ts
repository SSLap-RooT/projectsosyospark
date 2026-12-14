import {
  apiErrorResponseSchema,
  createPostCommentRequestSchema,
  createPostCommentResponseSchema,
  createPostResponseSchema,
  createStoryResponseSchema,
  deletePostCommentResponseSchema,
  deletePostResponseSchema,
  feedResponseSchema,
  getPostResponseSchema,
  getStoryResponseSchema,
  likePostResponseSchema,
  notificationOkResponseSchema,
  notificationsResponseSchema,
  pollVoteResponseSchema,
  postBusinessTagOptionsResponseSchema,
  postEligibilityResponseSchema,
  postFriendTagOptionsResponseSchema,
  type PostEligibilityResponse,
  type PostBusinessTag,
  type PostFriendTag,
  postCommentsResponseSchema,
  storiesResponseSchema,
  storyArchiveResponseSchema,
  storyLikeResponseSchema,
  storyOkResponseSchema,
  storySaveResponseSchema,
  storyShareDmRequestSchema,
  unreadCountResponseSchema,
  unlikePostResponseSchema,
  updatePostCommentRequestSchema,
  updatePostCommentResponseSchema,
  uploadPostMediaResponseSchema,
  type CreatePostRequest,
  type CreatePostCommentRequest,
  type FeedResponse,
  type Notification,
  type Post,
  type PostCommentsResponse,
  type StoriesResponse,
  type Story,
  type StoryArchiveResponse,
  type StoryLikeResponse,
  type StorySaveResponse,
  type UpdatePostCommentRequest,
  type UploadPostMediaResponse,
} from '@sosyospark/contracts';
import {
  cachedRequest,
  invalidateRequestCache,
  primeRequestCache,
} from '../auth/client-request-cache';
import { resolveUploadMime } from '../uploads/upload-mime';

const NOTIFICATION_UNREAD_CACHE_KEY = 'unread:notifications';
const UNREAD_MAX_AGE_MS = 30_000;
export const NOTIFICATION_COUNT_CHANGED = 'sosyospark:notification-count-changed';

export class FeedApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'FeedApiError';
    this.code = code;
    this.status = status;
  }
}

export async function fetchUnreadCount(options: { force?: boolean } = {}): Promise<number> {
  return cachedRequest(
    NOTIFICATION_UNREAD_CACHE_KEY,
    UNREAD_MAX_AGE_MS,
    async () => {
      const response = await fetch('/api/v1/notifications/unread-count', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) throw await parseError(response);
      return unreadCountResponseSchema.parse(await response.json()).unreadCount;
    },
    options,
  );
}

export function primeUnreadCount(unreadCount: number): void {
  primeRequestCache(NOTIFICATION_UNREAD_CACHE_KEY, unreadCount, UNREAD_MAX_AGE_MS);
}

export async function fetchNotificationPreview(): Promise<Notification[]> {
  const response = await fetch('/api/v1/notifications?limit=8', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw await parseError(response);
  return notificationsResponseSchema.parse(await response.json()).notifications;
}

export async function markNotificationRead(publicId: string): Promise<void> {
  const response = await fetch(`/api/v1/notifications/${publicId}/read`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  notificationOkResponseSchema.parse(await response.json());
  window.dispatchEvent(new Event(NOTIFICATION_COUNT_CHANGED));
}

export async function markAllNotificationsRead(): Promise<void> {
  const response = await fetch('/api/v1/notifications/read-all', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  notificationOkResponseSchema.parse(await response.json());
  primeUnreadCount(0);
  window.dispatchEvent(new Event(NOTIFICATION_COUNT_CHANGED));
}

export async function fetchStories(options: { force?: boolean } = {}): Promise<StoriesResponse> {
  if (options.force) invalidateRequestCache('story:session:');
  return cachedRequest(
    'stories:active',
    30_000,
    async () => {
      const response = await fetch('/api/v1/stories', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) throw await parseError(response);
      return storiesResponseSchema.parse(await response.json());
    },
    { ...options, session: { parse: (value) => storiesResponseSchema.parse(value) } },
  );
}

export async function fetchStory(publicId: string): Promise<{ story: Story; items: Story[] }> {
  const response = await fetch(`/api/v1/stories/${publicId}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw await parseError(response);
  return getStoryResponseSchema.parse(await response.json());
}

export async function createStory(mediaToken: string, text?: string): Promise<Story> {
  const response = await fetch('/api/v1/stories', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ mediaToken, visibility: 'public', text: text || null }),
  });
  if (!response.ok) throw await parseError(response);
  const story = createStoryResponseSchema.parse(await response.json()).story;
  invalidateStoryCache();
  return story;
}

export async function deleteStory(publicId: string): Promise<void> {
  const response = await fetch(`/api/v1/stories/${publicId}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  storyOkResponseSchema.parse(await response.json());
  invalidateStoryCache();
}

export async function likeStory(publicId: string): Promise<StoryLikeResponse> {
  const response = await fetch(`/api/v1/stories/${publicId}/like`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  const result = storyLikeResponseSchema.parse(await response.json());
  invalidateStoryCache();
  return result;
}

export async function unlikeStory(publicId: string): Promise<StoryLikeResponse> {
  const response = await fetch(`/api/v1/stories/${publicId}/like`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  const result = storyLikeResponseSchema.parse(await response.json());
  invalidateStoryCache();
  return result;
}

export async function saveStory(publicId: string): Promise<StorySaveResponse> {
  const response = await fetch(`/api/v1/stories/${publicId}/save`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  const result = storySaveResponseSchema.parse(await response.json());
  invalidateStoryCache();
  return result;
}

export async function unsaveStory(publicId: string): Promise<StorySaveResponse> {
  const response = await fetch(`/api/v1/stories/${publicId}/save`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  const result = storySaveResponseSchema.parse(await response.json());
  invalidateStoryCache();
  return result;
}

function invalidateStoryCache(): void {
  invalidateRequestCache('stories:');
  invalidateRequestCache('story:session:');
}

export async function shareStoryDm(publicId: string, recipientUserId: string): Promise<void> {
  const body = storyShareDmRequestSchema.parse({ recipientUserId });
  const response = await fetch(`/api/v1/stories/${publicId}/share-dm`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await parseError(response);
  storyOkResponseSchema.parse(await response.json());
}

export async function fetchStoryArchive(username: string): Promise<StoryArchiveResponse> {
  const response = await fetch(`/api/v1/stories/users/${encodeURIComponent(username)}/archive`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw await parseError(response);
  return storyArchiveResponseSchema.parse(await response.json());
}

async function parseError(response: Response): Promise<FeedApiError> {
  try {
    const json: unknown = await response.json();
    const parsed = apiErrorResponseSchema.safeParse(json);
    if (parsed.success) {
      return new FeedApiError(parsed.data.code, parsed.data.message, response.status);
    }
  } catch {
    // keep fallback
  }
  return new FeedApiError('UNKNOWN', 'Request failed', response.status);
}

export async function fetchFeed(
  cursor?: string,
  options: { force?: boolean } = {},
): Promise<FeedResponse> {
  const load = async () => {
    const url = new URL('/api/v1/feed', window.location.origin);
    url.searchParams.set('limit', '10');
    if (cursor) {
      url.searchParams.set('cursor', cursor);
    }
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) {
      throw await parseError(response);
    }
    return feedResponseSchema.parse(await response.json());
  };
  if (cursor) return load();
  return cachedRequest(`feed:first:${window.location.pathname}`, 30_000, load, {
    ...options,
    session: { parse: (value) => feedResponseSchema.parse(value) },
  });
}

export async function fetchPost(publicId: string): Promise<Post> {
  const response = await fetch(`/api/v1/posts/${publicId}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return getPostResponseSchema.parse(await response.json()).post;
}

export async function fetchPostEligibility(): Promise<PostEligibilityResponse> {
  const response = await fetch('/api/v1/posts/eligibility', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return postEligibilityResponseSchema.parse(await response.json());
}

export async function fetchFriendTagOptions(q = ''): Promise<PostFriendTag[]> {
  const url = new URL('/api/v1/posts/tag-options/friends', window.location.origin);
  if (q.trim()) url.searchParams.set('q', q.trim());
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw await parseError(response);
  return postFriendTagOptionsResponseSchema.parse(await response.json()).friends;
}

export async function fetchBusinessTagOptions(q = ''): Promise<PostBusinessTag[]> {
  const url = new URL('/api/v1/posts/tag-options/businesses', window.location.origin);
  if (q.trim()) url.searchParams.set('q', q.trim());
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw await parseError(response);
  return postBusinessTagOptionsResponseSchema.parse(await response.json()).businesses;
}

export async function fetchProfilePosts(username: string, cursor?: string): Promise<FeedResponse> {
  const url = new URL(
    `/api/v1/posts/profile/${encodeURIComponent(username)}`,
    window.location.origin,
  );
  url.searchParams.set('limit', '10');
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return feedResponseSchema.parse(await response.json());
}

async function uploadMediaTo(url: string, file: File): Promise<UploadPostMediaResponse> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const mimeType = resolveUploadMime(file, head);
  if (!mimeType) {
    // 415: sunucunun da döndüreceği kod, böylece çağıranlar aynı kodu görür.
    throw new FeedApiError('MEDIA_UNSUPPORTED_TYPE', 'Bu dosya türü desteklenmiyor.', 415);
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': mimeType,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    credentials: 'include',
    body: file,
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return uploadPostMediaResponseSchema.parse(await response.json());
}

export async function uploadPostMedia(
  file: File,
  eventPublicId?: string,
): Promise<UploadPostMediaResponse> {
  const url = new URL('/api/v1/posts/media', window.location.origin);
  if (eventPublicId) url.searchParams.set('eventPublicId', eventPublicId);
  return uploadMediaTo(url.toString(), file);
}

export async function uploadStoryMedia(file: File): Promise<UploadPostMediaResponse> {
  return uploadMediaTo('/api/v1/stories/media', file);
}

export async function createPost(input: CreatePostRequest): Promise<Post> {
  const response = await fetch('/api/v1/posts', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const parsed = createPostResponseSchema.parse(await response.json());
  invalidateRequestCache('feed:first:');
  return parsed.post;
}

export async function deletePost(publicId: string): Promise<void> {
  const response = await fetch(`/api/v1/posts/${publicId}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  deletePostResponseSchema.parse(await response.json());
  invalidateRequestCache('feed:first:');
}

export async function openPostToMembers(publicId: string): Promise<Post> {
  const response = await fetch(`/api/v1/posts/${publicId}/open-to-members`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await parseError(response);
  const result = getPostResponseSchema.parse(await response.json());
  invalidateRequestCache('feed:first:');
  return result.post;
}

export async function likePost(publicId: string): Promise<Post> {
  const response = await fetch(`/api/v1/posts/${publicId}/like`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const post = likePostResponseSchema.parse(await response.json()).post;
  invalidateRequestCache('feed:first:');
  return post;
}

export async function unlikePost(publicId: string): Promise<Post> {
  const response = await fetch(`/api/v1/posts/${publicId}/like`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const post = unlikePostResponseSchema.parse(await response.json()).post;
  invalidateRequestCache('feed:first:');
  return post;
}

export async function votePoll(publicId: string, optionPublicId: string): Promise<Post> {
  const response = await fetch(`/api/v1/posts/${publicId}/poll-vote`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ optionPublicId }),
  });
  if (!response.ok) throw await parseError(response);
  const post = pollVoteResponseSchema.parse(await response.json()).post;
  invalidateRequestCache('feed:first:');
  return post;
}

export async function fetchPostComments(
  publicId: string,
  cursor?: string,
): Promise<PostCommentsResponse> {
  const url = new URL(`/api/v1/posts/${publicId}/comments`, window.location.origin);
  url.searchParams.set('limit', '10');
  if (cursor) {
    url.searchParams.set('cursor', cursor);
  }
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return postCommentsResponseSchema.parse(await response.json());
}

export async function createPostComment(
  publicId: string,
  input: CreatePostCommentRequest,
): Promise<{ comment: PostCommentsResponse['comments'][number]; post: Post }> {
  const body = createPostCommentRequestSchema.parse(input);
  const response = await fetch(`/api/v1/posts/${publicId}/comments`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const result = createPostCommentResponseSchema.parse(await response.json());
  invalidateRequestCache('feed:first:');
  return result;
}

export async function updatePostComment(
  publicId: string,
  commentPublicId: string,
  input: UpdatePostCommentRequest,
): Promise<PostCommentsResponse['comments'][number]> {
  const body = updatePostCommentRequestSchema.parse(input);
  const response = await fetch(`/api/v1/posts/${publicId}/comments/${commentPublicId}`, {
    method: 'PATCH',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return updatePostCommentResponseSchema.parse(await response.json()).comment;
}

export async function deletePostComment(publicId: string, commentPublicId: string): Promise<Post> {
  const response = await fetch(`/api/v1/posts/${publicId}/comments/${commentPublicId}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const result = deletePostCommentResponseSchema.parse(await response.json());
  invalidateRequestCache('feed:first:');
  return result.post;
}
