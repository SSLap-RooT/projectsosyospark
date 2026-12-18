import { render as renderBase, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EligibleEvent, Post, PostComment, SessionUser } from '@sosyospark/contracts';
import { getMessages } from '../locale';
import { fetchCityDiscover } from '../discover/discover-api';
import { fetchRailAds } from '../ads/ads-placement-api';
import { FeedExperience } from './feed';
import { ComposeProvider } from './compose-sheet';
import {
  createPostComment,
  createPost,
  deletePostComment,
  fetchFeed,
  fetchBusinessTagOptions,
  fetchFriendTagOptions,
  fetchNotificationPreview,
  fetchPostEligibility,
  fetchPostComments,
  fetchStories,
  fetchUnreadCount,
  likePost,
  openPostToMembers,
  unlikePost,
  updatePostComment,
} from './feed-api';

vi.mock('./feed-api', () => ({
  createPost: vi.fn(),
  createPostComment: vi.fn(),
  deletePost: vi.fn(),
  deletePostComment: vi.fn(),
  fetchFeed: vi.fn(),
  fetchBusinessTagOptions: vi.fn(),
  fetchFriendTagOptions: vi.fn(),
  fetchNotificationPreview: vi.fn(),
  fetchPostEligibility: vi.fn(),
  fetchPostComments: vi.fn(),
  fetchStories: vi.fn(),
  fetchUnreadCount: vi.fn(),
  likePost: vi.fn(),
  openPostToMembers: vi.fn(),
  unlikePost: vi.fn(),
  updatePostComment: vi.fn(),
  uploadPostMedia: vi.fn(),
  uploadStoryMedia: vi.fn(),
  createStory: vi.fn(),
  deleteStory: vi.fn(),
  fetchStory: vi.fn(),
  votePoll: vi.fn(),
}));

vi.mock('../discover/discover-api', () => ({ fetchCityDiscover: vi.fn() }));

vi.mock('../ads/ads-placement-api', () => ({
  fetchRailAds: vi.fn().mockResolvedValue([]),
  recordAdImpression: vi.fn().mockResolvedValue(false),
  recordAdClick: vi.fn(),
}));

const messages = getMessages('en');

function render(ui: ReactNode) {
  return renderBase(
    <ComposeProvider messages={messages} locale="en" user={user}>
      {ui}
    </ComposeProvider>,
  );
}

const user: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ada@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: true,
  location: null,
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'ada@example.com',
    username: 'ada',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada Lovelace',
    hideLastName: false,
    bio: null,
    avatarKey: null,
    avatarUrl: null,
    memberSince: '2026-01-01T00:00:00.000Z',
    themePreference: 'light',
  },
  premium: {
    isPremium: false,
    premiumExpiresAt: null,
    groupCreationLimit: 3,
    postMediaLimit: 4,
    standardGroupCreationLimit: 3,
    premiumGroupCreationLimit: 10,
    standardPostMediaLimit: 4,
    premiumPostMediaLimit: 4,
    showcaseEnabled: false,
    dailyStoryLimit: 2,
    adFree: false,
  },
  accountKind: 'member',
  managedOrganization: null,
  platformRole: 'standard_user',
  interestSurveyCompleted: false,
  interestSurveyRequired: false,
};

function post(overrides: Partial<Post> = {}): Post {
  return {
    publicId: '10000000-0000-4000-8000-000000000001',
    author: {
      userId: user.id,
      username: 'ada',
      displayName: 'Ada Lovelace',
      avatarKey: null,
      avatarUrl: null,
    },
    scope: 'district',
    visibility: 'public',
    status: 'published',
    kind: 'standard',
    provinceId: '20000000-0000-4000-8000-000000000001',
    districtId: '30000000-0000-4000-8000-000000000001',
    provinceSlug: 'antalya',
    districtSlug: 'muratpasa',
    body: 'Hello neighbors',
    publishedAt: '2026-01-01T00:00:00.000Z',
    editedAt: null,
    media: [],
    likeCount: 0,
    commentCount: 0,
    likedByViewer: false,
    viewerCanDelete: true,
    originalPost: null,
    poll: null,
    mentions: [],
    friendTags: [],
    businessTags: [],
    event: null,
    organization: null,
    showInFeed: true,
    boosted: false,
    ...overrides,
  };
}

function comment(overrides: Partial<PostComment> = {}): PostComment {
  return {
    publicId: '40000000-0000-4000-8000-000000000001',
    author: {
      userId: user.id,
      username: 'ada',
      displayName: 'Ada Lovelace',
      avatarKey: null,
      avatarUrl: null,
    },
    body: 'First comment',
    status: 'published',
    editedAt: null,
    createdAt: '2026-01-01T00:01:00.000Z',
    updatedAt: '2026-01-01T00:01:00.000Z',
    viewerCanEdit: true,
    viewerCanDelete: true,
    ...overrides,
  };
}

describe('FeedExperience interactions', () => {
  beforeEach(() => {
    vi.mocked(fetchFeed).mockReset();
    vi.mocked(fetchBusinessTagOptions).mockReset();
    vi.mocked(fetchFriendTagOptions).mockReset();
    vi.mocked(fetchStories).mockReset();
    vi.mocked(fetchNotificationPreview).mockReset();
    vi.mocked(fetchPostEligibility).mockReset();
    vi.mocked(createPost).mockReset();
    vi.mocked(fetchUnreadCount).mockReset();
    vi.mocked(fetchPostComments).mockReset();
    vi.mocked(likePost).mockReset();
    vi.mocked(unlikePost).mockReset();
    vi.mocked(createPostComment).mockReset();
    vi.mocked(updatePostComment).mockReset();
    vi.mocked(deletePostComment).mockReset();
    vi.mocked(fetchStories).mockResolvedValue({
      stories: [],
      rings: [],
      quota: { activeCount: 0, maxActive: 5, dailyCount: 0, dailyLimit: 2 },
    });
    vi.mocked(fetchNotificationPreview).mockResolvedValue([]);
    vi.mocked(fetchPostEligibility).mockResolvedValue({
      canPost: false,
      reason: 'event_attendance_required',
      postingWindowDays: 3,
      maxPostsPerEvent: 3,
      maxFeedPostsPerEvent: 2,
      events: [],
      interests: [],
      interestPostsToday: 0,
      interestPostsDailyLimit: 1,
    });
    vi.mocked(fetchUnreadCount).mockResolvedValue(0);
    vi.mocked(fetchFriendTagOptions).mockResolvedValue([]);
    vi.mocked(fetchBusinessTagOptions).mockResolvedValue([]);
  });

  it.each([true, false])(
    'preserves real ad requests and hides empty previews on an empty feed (has post %s)',
    async (hasPost) => {
      vi.mocked(fetchFeed).mockResolvedValue({
        posts: hasPost ? [post({})] : [],
        nextCursor: null,
      });
      vi.mocked(fetchRailAds).mockClear();
      const frame = (adFree: boolean) => (
        <ComposeProvider messages={messages} locale="en" user={user}>
          <FeedExperience
            locale="en"
            messages={messages}
            user={{ ...user, premium: { ...user.premium, isPremium: true, adFree } }}
          />
        </ComposeProvider>
      );
      const view = renderBase(frame(true));
      await waitFor(() => expect(fetchFeed).toHaveBeenCalled());
      expect(fetchRailAds).not.toHaveBeenCalled();
      expect(view.container.querySelectorAll('.ad-slot-preview')).toHaveLength(0);
      view.rerender(frame(false));
      await waitFor(() => expect(fetchRailAds).toHaveBeenCalled());
      await waitFor(() =>
        expect(view.container.querySelectorAll('.ad-slot-preview')).toHaveLength(hasPost ? 2 : 0),
      );
      view.rerender(frame(true));
      expect(view.container.querySelectorAll('.ad-slot-preview')).toHaveLength(0);
    },
  );

  it('loads the feed without requesting a daily plan', async () => {
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [], nextCursor: null });
    vi.mocked(fetchCityDiscover).mockClear();
    render(<FeedExperience locale="en" messages={messages} user={user} />);
    await waitFor(() => expect(fetchFeed).toHaveBeenCalled());
    expect(fetchCityDiscover).not.toHaveBeenCalledWith(
      'events',
      expect.anything(),
      expect.objectContaining({ when: 'plan' }),
    );
  });

  it('requires confirmation before opening a friends post to signed-in members', async () => {
    const current = post({ visibility: 'friends', viewerCanDelete: true });
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [current], nextCursor: null });
    vi.mocked(openPostToMembers).mockResolvedValue({
      ...current,
      visibility: 'public',
      membersOnly: true,
    });
    render(<FeedExperience messages={messages} locale="en" user={user} />);
    const card = await screen.findByRole('article');
    await userEvent.click(within(card).getByRole('button', { name: messages.shell.more }));
    await userEvent.click(await screen.findByText('Share with all members'));
    expect(openPostToMembers).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Share with all members' }));
    expect(openPostToMembers).toHaveBeenCalledWith(current.publicId);
    expect(await screen.findByText('All members')).toBeInTheDocument();
  });

  it('opens external sharing without creating a new post and inserts comment emoji', async () => {
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [post()], nextCursor: null });
    vi.mocked(fetchPostComments).mockResolvedValue({ comments: [], nextCursor: null });
    render(<FeedExperience messages={messages} locale="en" user={user} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Share post' }));
    expect(screen.getByRole('dialog', { name: 'Share post' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Facebook' }).getAttribute('href')).toContain(
      'facebook.com/sharer/sharer.php',
    );
    expect(screen.getByRole('link', { name: 'X' }).getAttribute('href')).toContain(
      'twitter.com/intent/tweet',
    );
    expect(createPost).not.toHaveBeenCalled();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }),
    );
    await userEvent.click(screen.getByRole('button', { name: messages.feed.commentsLabel }));
    await userEvent.click(screen.getByRole('button', { name: messages.feed.addEmoji }));
    await userEvent.click(screen.getByRole('button', { name: '😊' }));
    expect(screen.getByRole('textbox', { name: messages.feed.commentPlaceholder })).toHaveValue(
      '😊',
    );
  });

  it.each(['image', 'video'] as const)(
    'renders news %s before the heading and article text',
    async (mediaType) => {
      const title = 'New market';
      vi.mocked(fetchFeed).mockResolvedValue({
        posts: [
          post({
            body: title + '\n\nOpen on Sunday.',
            news: { title, publicId: post().publicId, provinceName: 'Amasya', isReporter: false },
            media: [
              {
                id: post().publicId,
                mediaType,
                mimeType: mediaType === 'image' ? 'image/jpeg' : 'video/mp4',
                width: 800,
                height: 600,
                sizeBytes: 400,
                position: 0,
                url: '/news-media',
              },
            ],
          }),
        ],
        nextCursor: null,
      });
      render(<FeedExperience messages={messages} locale="en" user={user} />);
      const heading = await screen.findByRole('heading', { name: title });
      const media = heading.closest('article')!.querySelector('[src="/news-media"]')!;
      expect(
        media.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        heading.compareDocumentPosition(screen.getByText('Open on Sunday.')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );
  it('shows the padded news label only for news and captions generated images', async () => {
    const news = {
      publicId: post().publicId,
      provinceName: 'Amasya',
      isReporter: false,
      editorialSlug: 'local-article',
    };
    vi.mocked(fetchFeed).mockResolvedValue({
      posts: [
        post(),
        post({
          publicId: '10000000-0000-4000-8000-000000000002',
          body: 'Source article',
          news: { ...news, imageGenerated: false },
        }),
        post({
          publicId: '10000000-0000-4000-8000-000000000003',
          body: 'Illustrated article',
          news: { ...news, imageGenerated: true },
        }),
      ],
      nextCursor: null,
    });
    render(<FeedExperience messages={messages} locale="en" user={user} />);
    const ordinary = (await screen.findByText('Hello neighbors')).closest('article')!;
    expect(ordinary.querySelector('.post__news-context')).toBeNull();
    const sourced = screen.getByText('Source article').closest('article')!;
    expect(within(sourced).getByText('Amasya · Local news').parentElement).toHaveClass(
      'post__news-context',
    );
    expect(within(sourced).queryByText('AI-generated illustration')).not.toBeInTheDocument();
    const illustrated = screen.getByText('Illustrated article').closest('article')!;
    expect(within(illustrated).getByText('AI-generated illustration')).toBeVisible();
  });

  it('creates an event post from the feed card dialog and refreshes authoritative data', async () => {
    const eligibleEvent: EligibleEvent = {
      publicId: '50000000-0000-4000-8000-000000000001',
      slug: 'summer-meetup',
      title: 'Summer Meetup',
      endsAt: '2026-08-18T20:00:00.000Z',
      postingClosesAt: '2026-08-21T20:00:00.000Z',
      usedPosts: 0,
      remainingPosts: 3,
      usedFeedPosts: 0,
      remainingFeedPosts: 2,
      maxPosts: 3,
      maxFeedPosts: 2,
    };
    const createdPost = post({
      body: 'A real event update',
      event: {
        publicId: eligibleEvent.publicId,
        slug: eligibleEvent.slug,
        title: eligibleEvent.title,
      },
      showInFeed: true,
    });
    vi.mocked(fetchPostEligibility).mockResolvedValue({
      canPost: true,
      reason: null,
      postingWindowDays: 3,
      maxPostsPerEvent: 3,
      maxFeedPostsPerEvent: 2,
      events: [eligibleEvent],
      interests: [],
      interestPostsToday: 0,
      interestPostsDailyLimit: 1,
    });
    vi.mocked(fetchFeed)
      .mockResolvedValueOnce({ posts: [], nextCursor: null })
      .mockResolvedValueOnce({ posts: [createdPost], nextCursor: null });
    vi.mocked(createPost).mockResolvedValue(createdPost);
    const actor = userEvent.setup();
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    await actor.click(await screen.findByRole('button', { name: messages.feed.composerOpen }));
    await actor.click(await screen.findByRole('button', { name: /Event post/ }));
    await actor.click(await screen.findByRole('button', { name: /Summer Meetup/ }));
    await actor.type(
      screen.getByLabelText(messages.feed.composePlaceholder),
      'A real event update',
    );
    await actor.click(screen.getByRole('checkbox', { name: messages.feed.composeShowInFeed }));
    await actor.click(screen.getByRole('button', { name: messages.feed.submit }));

    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith(
        expect.objectContaining({
          body: 'A real event update',
          eventPublicId: eligibleEvent.publicId,
          showInFeed: true,
        }),
      ),
    );
    expect(await screen.findByText('A real event update')).toBeInTheDocument();
    expect(fetchPostEligibility).toHaveBeenCalledTimes(3);
  });

  it('offers interest setup inside the composer while keeping management and allowance text off the feed card', async () => {
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [], nextCursor: null });
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    const open = await screen.findByRole('button', { name: messages.feed.composerOpen });
    expect(screen.queryByRole('button', { name: /Free post/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: messages.feed.composeManageInterests }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        messages.feed.composeRemainingInterestPosts
          .replace('{remaining}', '1')
          .replace('{max}', '1'),
      ),
    ).not.toBeInTheDocument();
    await userEvent.click(open);
    await userEvent.click(await screen.findByRole('button', { name: /Free post/ }));
    expect(await screen.findByText(messages.feed.composeInterestSetup)).toBeInTheDocument();
  });

  it('submits selected friend and business tags as structured identifiers', async () => {
    const eligibleEvent: EligibleEvent = {
      publicId: '50000000-0000-4000-8000-000000000011',
      slug: 'tag-event',
      title: 'Tag Event',
      endsAt: '2026-08-18T20:00:00.000Z',
      postingClosesAt: '2026-08-21T20:00:00.000Z',
      usedPosts: 0,
      remainingPosts: 3,
      usedFeedPosts: 0,
      remainingFeedPosts: 2,
      maxPosts: 3,
      maxFeedPosts: 2,
    };
    const friend = {
      userId: '60000000-0000-4000-8000-000000000001',
      username: 'grace',
      displayName: 'Grace Hopper',
      avatarKey: null,
      avatarUrl: null,
    };
    const business = {
      publicId: '70000000-0000-4000-8000-000000000001',
      slug: 'local-coffee',
      name: 'Local Coffee',
      logoUrl: null,
      verified: true,
    };
    vi.mocked(fetchPostEligibility).mockResolvedValue({
      canPost: true,
      reason: null,
      postingWindowDays: 3,
      maxPostsPerEvent: 3,
      maxFeedPostsPerEvent: 2,
      events: [eligibleEvent],
      interests: [],
      interestPostsToday: 0,
      interestPostsDailyLimit: 1,
    });
    vi.mocked(fetchFriendTagOptions).mockResolvedValue([friend]);
    vi.mocked(fetchBusinessTagOptions).mockResolvedValue([business]);
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [], nextCursor: null });
    vi.mocked(createPost).mockResolvedValue(
      post({ friendTags: [friend], businessTags: [business], body: 'Together' }),
    );
    const actor = userEvent.setup();
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    await actor.click(await screen.findByRole('button', { name: messages.feed.composerOpen }));
    await actor.click(await screen.findByRole('button', { name: /Event post/ }));
    await actor.click(await screen.findByRole('button', { name: /Tag Event/ }));
    await actor.type(screen.getByLabelText(messages.feed.composePlaceholder), 'Together');
    await actor.click(screen.getByRole('button', { name: messages.feed.tagFriend }));
    expect(fetchFriendTagOptions).not.toHaveBeenCalled();
    await actor.type(
      screen.getByRole('searchbox', { name: messages.feed.tagSearchPlaceholder }),
      'Gr',
    );
    await actor.click(await screen.findByRole('button', { name: /Grace Hopper/ }));
    await actor.click(screen.getByRole('button', { name: messages.feed.tagBusiness }));
    await actor.clear(screen.getByRole('searchbox', { name: messages.feed.tagSearchPlaceholder }));
    await actor.type(
      screen.getByRole('searchbox', { name: messages.feed.tagSearchPlaceholder }),
      'L',
    );
    await actor.click(await screen.findByRole('button', { name: /Local Coffee/ }));
    expect(fetchBusinessTagOptions).toHaveBeenCalledWith('L');
    await actor.click(screen.getByRole('button', { name: messages.feed.submit }));

    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith(
        expect.objectContaining({
          friendTagUserIds: [friend.userId],
          businessTagPublicIds: [business.publicId],
        }),
      ),
    );
  });

  it('optimistically likes and rolls back on failure', async () => {
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [post()], nextCursor: null });
    vi.mocked(likePost).mockRejectedValue(new Error('network'));
    const actor = userEvent.setup();
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    expect(await screen.findByText('Hello neighbors')).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: messages.feed.like }));
    await waitFor(() => expect(screen.getByText(messages.feed.likeError)).toBeInTheDocument());
    const likeButton = screen.getByRole('button', { name: messages.feed.like });
    expect(likeButton).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Likes · 0' })).toBeInTheDocument();
  });

  it('creates a comment once while submit is busy', async () => {
    const basePost = post();
    const created = comment();
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [basePost], nextCursor: null });
    vi.mocked(fetchPostComments).mockResolvedValue({ comments: [], nextCursor: null });
    vi.mocked(createPostComment).mockResolvedValue({
      comment: created,
      post: { ...basePost, commentCount: 1 },
    });
    const actor = userEvent.setup();
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    await actor.click(await screen.findByRole('button', { name: messages.feed.commentsLabel }));
    await actor.type(screen.getByLabelText(messages.feed.commentPlaceholder), 'First comment');
    const submit = screen.getByRole('button', { name: messages.feed.commentSubmit });
    await actor.click(submit);
    await actor.click(submit);

    expect(createPostComment).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('First comment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.feed.commentsLabel })).toHaveTextContent(
      '1',
    );
  });

  it('edits and deletes an owned comment', async () => {
    const basePost = post({ commentCount: 1 });
    const existing = comment();
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [basePost], nextCursor: null });
    vi.mocked(fetchPostComments).mockResolvedValue({ comments: [existing], nextCursor: null });
    vi.mocked(updatePostComment).mockResolvedValue(comment({ body: 'Edited comment' }));
    vi.mocked(deletePostComment).mockResolvedValue({ ...basePost, commentCount: 0 });
    const actor = userEvent.setup();
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    await actor.click(await screen.findByRole('button', { name: messages.feed.commentsLabel }));
    await actor.click(await screen.findByRole('button', { name: messages.feed.editComment }));
    const editField = screen.getByDisplayValue('First comment');
    await actor.clear(editField);
    await actor.type(editField, 'Edited comment');
    await actor.click(screen.getByText(messages.feed.saveComment));
    expect(await screen.findByText('Edited comment')).toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: messages.feed.deleteComment }));
    expect(deletePostComment).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Edited comment')).not.toBeInTheDocument();
  });

  it('renders business posts with business identity and badge', async () => {
    const bizPost = post({
      body: 'Special coffee discount today',
      organization: {
        publicId: 'org-pub-1',
        slug: 'amasya-kahvecisi',
        name: 'Amasya Kahvecisi',
        logoUrl: '/api/v1/organizations/amasya-kahvecisi/media/logo',
        verified: true,
      },
    });
    vi.mocked(fetchFeed).mockResolvedValue({ posts: [bizPost], nextCursor: null });
    render(<FeedExperience messages={messages} locale="en" user={user} />);

    expect(await screen.findByText('Amasya Kahvecisi')).toBeInTheDocument();
    expect(screen.getByText('Special coffee discount today')).toBeInTheDocument();
    expect(screen.getByText(messages.feed.businessBadge)).toBeInTheDocument();
  });

  it('shows the selected interest on a post card', async () => {
    vi.mocked(fetchFeed).mockResolvedValue({
      posts: [
        post({
          interest: {
            publicId: '00000000-0000-4000-8000-000000000099',
            slug: 'hiking',
            name: 'Hiking',
          },
        }),
      ],
      nextCursor: null,
    });
    render(<FeedExperience messages={messages} locale="en" user={user} />);
    expect(await screen.findByText('Hiking')).toBeInTheDocument();
  });

  it.each([3, 6, 8])(
    'keeps the authoritative daily allowance %i inside the composer only',
    async (limit) => {
      vi.mocked(fetchFeed).mockResolvedValue({ posts: [], nextCursor: null });
      vi.mocked(fetchPostEligibility).mockResolvedValue({
        canPost: true,
        reason: null,
        postingWindowDays: 3,
        maxPostsPerEvent: 3,
        maxFeedPostsPerEvent: 2,
        events: [],
        interests: [
          { publicId: '00000000-0000-4000-8000-000000000099', slug: 'hiking', name: 'Hiking' },
        ],
        interestPostsToday: 1,
        interestPostsDailyLimit: limit,
      });
      render(<FeedExperience messages={messages} locale="en" user={user} />);
      const open = await screen.findByRole('button', { name: messages.feed.composerOpen });
      const quota = messages.feed.composeRemainingInterestPosts
        .replace('{remaining}', String(limit - 1))
        .replace('{max}', String(limit));
      expect(screen.queryByText(quota)).not.toBeInTheDocument();
      await userEvent.click(open);
      expect(await screen.findByText(quota)).toBeInTheDocument();
    },
  );
});
