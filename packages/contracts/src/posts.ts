import { z } from 'zod';
import { sponsoredFeedItemSchema } from './ads.js';

export const POST_BODY_MAX_LENGTH = 2000;
export const POST_MEDIA_MAX_ITEMS = 4;
export const POST_COMMENT_BODY_MAX_LENGTH = 1000;
export const POST_FRIEND_TAG_MAX_ITEMS = 10;
export const POST_BUSINESS_TAG_MAX_ITEMS = 5;
/** Etkinlik gönderilerine eklenen videolar için üst süre sınırı (saniye). */
export const POST_VIDEO_MAX_SECONDS = 180;

export const postScopeSchema = z.enum(['province', 'district']);
export const postVisibilitySchema = z.enum(['public', 'same_city', 'friends']);
export const createPostVisibilitySchema = z.enum(['same_city', 'friends']);
export const postStatusSchema = z.enum(['published', 'deleted', 'hidden']);
export const postMediaTypeSchema = z.enum(['image', 'video']);
export const postKindSchema = z.enum(['standard', 'repost', 'poll']);

export const postBodySchema = z
  .string()
  .trim()
  .min(1, { message: 'POST_BODY_EMPTY' })
  .max(POST_BODY_MAX_LENGTH, { message: 'POST_BODY_TOO_LONG' });

export const updateOrganizationPostRequestSchema = z
  .object({
    body: z.string().trim().max(POST_BODY_MAX_LENGTH).nullable(),
  })
  .strict();

export const uploadPostMediaResponseSchema = z.object({
  mediaToken: z.string().uuid(),
  media: z.object({
    mediaType: postMediaTypeSchema,
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
    sizeBytes: z.number().int().positive(),
  }),
});

export const uploadPostMediaQuerySchema = z
  .object({
    eventPublicId: z.string().uuid().optional(),
  })
  .strict();

export const EVENT_POST_QUOTA = 3;
export const EVENT_FEED_QUOTA = 2;
export const EVENT_POSTING_WINDOW_DAYS = 3;
/** Etkinlik kotası dışında, seçilen ilgi alanıyla günde yapılabilecek serbest gönderi sayısı. */
export const INTEREST_POST_DAILY_LIMIT = 3;

export const createPostRequestSchema = z
  .object({
    scope: postScopeSchema,
    visibility: createPostVisibilitySchema.default('same_city'),
    eventPublicId: z.string().uuid().optional(),
    interestPublicId: z.string().uuid().optional(),
    showInFeed: z.boolean().default(false),
    body: z.string().trim().max(POST_BODY_MAX_LENGTH).nullable().optional(),
    mediaTokens: z.array(z.string().uuid()).max(POST_MEDIA_MAX_ITEMS).default([]),
    friendTagUserIds: z.array(z.string().uuid()).max(POST_FRIEND_TAG_MAX_ITEMS).default([]),
    businessTagPublicIds: z.array(z.string().uuid()).max(POST_BUSINESS_TAG_MAX_ITEMS).default([]),
    repostOfPublicId: z.string().uuid().optional(),
    poll: z
      .object({
        question: z.string().trim().max(240).nullable().optional(),
        options: z.array(z.string().trim().min(1).max(160)).min(2).max(6),
        closesAt: z.string().datetime().nullable().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const hasBody = typeof value.body === 'string' && value.body.trim().length > 0;
    if (!hasBody && value.mediaTokens.length === 0 && !value.repostOfPublicId && !value.poll) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'POST_CONTENT_REQUIRED',
      });
    }
    if (value.repostOfPublicId && value.poll) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['poll'],
        message: 'POST_REPOST_POLL_EXCLUSIVE',
      });
    }
    if (value.eventPublicId && value.interestPublicId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['interestPublicId'],
        message: 'POST_EVENT_AND_INTEREST_EXCLUSIVE',
      });
    }
    if (!value.eventPublicId && !value.interestPublicId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['eventPublicId'],
        message: 'POST_TARGET_REQUIRED',
      });
    }
    if (value.poll) {
      const options = value.poll.options.map((option) => option.trim().toLocaleLowerCase('tr'));
      if (new Set(options).size !== options.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['poll', 'options'],
          message: 'POLL_OPTIONS_DUPLICATE',
        });
      }
    }
  });

export const feedQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
});

export const postCommentsQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const postCommentBodySchema = z
  .string()
  .trim()
  .min(1, { message: 'POST_COMMENT_BODY_EMPTY' })
  .max(POST_COMMENT_BODY_MAX_LENGTH, { message: 'POST_COMMENT_BODY_TOO_LONG' });

export const createPostCommentRequestSchema = z
  .object({
    body: postCommentBodySchema,
    clientMutationId: z.string().uuid().optional(),
  })
  .strict();

export const updatePostCommentRequestSchema = z
  .object({
    body: postCommentBodySchema,
  })
  .strict();

export const postAuthorSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  displayName: z.string(),
  avatarKey: z.string().nullable(),
  avatarUrl: z.string().nullable(),
});

export const postFriendTagSchema = postAuthorSchema;

export const postMediaSchema = z.object({
  id: z.string().uuid(),
  mediaType: postMediaTypeSchema,
  mimeType: z.string(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  sizeBytes: z.number().int().positive(),
  position: z.number().int().nonnegative(),
  url: z.string(),
});

export const mentionSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
});

export type PollOption = {
  publicId: string;
  body: string;
  position: number;
  voteCount: number;
  votedByViewer: boolean;
};

export type PostPoll = {
  publicId: string;
  question: string | null;
  closesAt: string | null;
  totalVotes: number;
  viewerOptionPublicId: string | null;
  options: PollOption[];
};

export const postEventSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
});

export const postOrganizationSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  verified: z.boolean().optional(),
});

export type PostOrganization = z.infer<typeof postOrganizationSchema>;

export const postBusinessTagSchema = postOrganizationSchema;

/**
 * Girişsiz ziyaretçiler için salt-okunur gönderi önizlemesi (SEO).
 * Viewer'a bağlı alanlar (beğeni, silme yetkisi, anket oyu) dışarıda kalır.
 */
export const publicPostPreviewSchema = z.object({
  publicId: z.string().uuid(),
  author: postAuthorSchema,
  organization: postOrganizationSchema.nullable(),
  scope: postScopeSchema,
  visibility: postVisibilitySchema,
  kind: postKindSchema,
  provinceName: z.string(),
  districtName: z.string().nullable(),
  body: z.string().nullable(),
  publishedAt: z.string().datetime(),
  media: z.array(postMediaSchema).max(POST_MEDIA_MAX_ITEMS),
  likeCount: z.number().int().nonnegative(),
  commentCount: z.number().int().nonnegative(),
  event: z
    .object({
      slug: z.string(),
      title: z.string(),
    })
    .nullable(),
});

export const publicPostPreviewResponseSchema = z.object({
  post: publicPostPreviewSchema,
});

export type PublicPostPreview = z.infer<typeof publicPostPreviewSchema>;

export interface Post {
  news?: NewsPostMetadata | null | undefined;
  publicId: string;
  author: z.infer<typeof postAuthorSchema>;
  organization: z.infer<typeof postOrganizationSchema> | null;
  scope: z.infer<typeof postScopeSchema>;
  visibility: z.infer<typeof postVisibilitySchema>;
  membersOnly?: boolean | undefined;
  status: z.infer<typeof postStatusSchema>;
  kind: z.infer<typeof postKindSchema>;
  provinceId: string;
  districtId: string | null;
  provinceSlug: string;
  districtSlug: string | null;
  body: string | null;
  publishedAt: string;
  editedAt: string | null;
  media: z.infer<typeof postMediaSchema>[];
  likeCount: number;
  commentCount: number;
  likedByViewer: boolean;
  viewerCanDelete: boolean;
  originalPost: Post | null;
  poll: PostPoll | null;
  mentions: z.infer<typeof mentionSchema>[];
  friendTags: z.infer<typeof postFriendTagSchema>[];
  businessTags: z.infer<typeof postBusinessTagSchema>[];
  event: z.infer<typeof postEventSchema> | null;
  interest?: { publicId: string; slug: string; name: string } | null | undefined;
  showInFeed: boolean;
  /** İşletme tarafından "Öne Çıkar" ile sponsorlanan gönderi. */
  boosted: boolean;
}

export const postSchema: z.ZodType<Post> = z.lazy(() =>
  z.object({
    news: newsPostMetadataSchema.nullable().optional(),
    publicId: z.string().uuid(),
    author: postAuthorSchema,
    organization: postOrganizationSchema.nullable(),
    scope: postScopeSchema,
    visibility: postVisibilitySchema,
    membersOnly: z.boolean().optional(),
    status: postStatusSchema,
    kind: postKindSchema,
    provinceId: z.string().uuid(),
    districtId: z.string().uuid().nullable(),
    provinceSlug: z.string(),
    districtSlug: z.string().nullable(),
    body: z.string().nullable(),
    publishedAt: z.string().datetime(),
    editedAt: z.string().datetime().nullable(),
    media: z.array(postMediaSchema).max(POST_MEDIA_MAX_ITEMS),
    likeCount: z.number().int().nonnegative(),
    commentCount: z.number().int().nonnegative(),
    likedByViewer: z.boolean(),
    viewerCanDelete: z.boolean(),
    originalPost: postSchema.nullable(),
    poll: z
      .object({
        publicId: z.string().uuid(),
        question: z.string().nullable(),
        closesAt: z.string().datetime().nullable(),
        totalVotes: z.number().int().nonnegative(),
        viewerOptionPublicId: z.string().uuid().nullable(),
        options: z.array(
          z.object({
            publicId: z.string().uuid(),
            body: z.string(),
            position: z.number().int().nonnegative(),
            voteCount: z.number().int().nonnegative(),
            votedByViewer: z.boolean(),
          }),
        ),
      })
      .nullable(),
    mentions: z.array(mentionSchema),
    friendTags: z.array(postFriendTagSchema).max(POST_FRIEND_TAG_MAX_ITEMS),
    businessTags: z.array(postBusinessTagSchema).max(POST_BUSINESS_TAG_MAX_ITEMS),
    event: postEventSchema.nullable(),
    interest: z
      .object({ publicId: z.string().uuid(), slug: z.string(), name: z.string() })
      .nullable()
      .optional(),
    showInFeed: z.boolean(),
    boosted: z.boolean(),
  }),
);

export const postCommentSchema = z.object({
  publicId: z.string().uuid(),
  author: postAuthorSchema,
  body: z.string().min(1).max(POST_COMMENT_BODY_MAX_LENGTH),
  status: z.literal('published'),
  editedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  viewerCanEdit: z.boolean(),
  viewerCanDelete: z.boolean(),
});

export const createPostResponseSchema = z.object({
  post: postSchema,
});

export const eligibleEventSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  endsAt: z.string().datetime({ offset: true }),
  postingClosesAt: z.string().datetime({ offset: true }),
  usedPosts: z.coerce.number().int().nonnegative(),
  remainingPosts: z.coerce.number().int().nonnegative(),
  usedFeedPosts: z.coerce.number().int().nonnegative(),
  remainingFeedPosts: z.coerce.number().int().nonnegative(),
  maxPosts: z.literal(EVENT_POST_QUOTA),
  maxFeedPosts: z.literal(EVENT_FEED_QUOTA),
});

export const interestOptionSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
});

export const postEligibilityResponseSchema = z.object({
  canPost: z.boolean(),
  reason: z
    .enum([
      'event_check_in_required',
      'event_attendance_required',
      'event_posting_window_expired',
      'event_post_quota_exhausted',
    ])
    .nullable(),
  postingWindowDays: z.literal(EVENT_POSTING_WINDOW_DAYS).default(EVENT_POSTING_WINDOW_DAYS),
  maxPostsPerEvent: z.literal(EVENT_POST_QUOTA).default(EVENT_POST_QUOTA),
  maxFeedPostsPerEvent: z.literal(EVENT_FEED_QUOTA).default(EVENT_FEED_QUOTA),
  events: z.array(eligibleEventSchema).default([]),
  /** Kullanıcının seçtiği ilgi alanları (günlük serbest gönderi hakkı için). */
  interests: z.array(interestOptionSchema).default([]),
  /** Bugün ilgi alanı kotası ile yapılmış gönderi sayısı. */
  interestPostsToday: z.number().int().nonnegative().default(0),
  interestPostsDailyLimit: z.number().int().nonnegative().default(INTEREST_POST_DAILY_LIMIT),
});

export const postTagSearchQuerySchema = z.object({
  q: z.string().trim().max(80).default(''),
  limit: z.coerce.number().int().min(1).max(20).default(20),
});

export const postFriendTagOptionsResponseSchema = z.object({
  friends: z.array(postFriendTagSchema),
});

export const postBusinessTagOptionsResponseSchema = z.object({
  businesses: z.array(postBusinessTagSchema),
});

export const feedResponseSchema = z.object({
  posts: z.array(postSchema),
  items: z
    .array(
      z.union([z.object({ type: z.literal('post'), post: postSchema }), sponsoredFeedItemSchema]),
    )
    .optional(),
  nextCursor: z.string().nullable(),
});

export const getPostResponseSchema = createPostResponseSchema;

export const deletePostResponseSchema = z.object({
  ok: z.literal(true),
});

export const likePostResponseSchema = z.object({
  post: postSchema,
});

export const unlikePostResponseSchema = z.object({
  post: postSchema,
});

export const postLikesQuerySchema = z.object({
  cursor: z.string().min(1).max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const postLikesResponseSchema = z.object({
  users: z.array(
    z.object({ username: z.string(), displayName: z.string(), avatarUrl: z.string().nullable() }),
  ),
  nextCursor: z.string().nullable(),
});

export const postCommentsResponseSchema = z.object({
  comments: z.array(postCommentSchema),
  nextCursor: z.string().nullable(),
});

export const createPostCommentResponseSchema = z.object({
  comment: postCommentSchema,
  post: postSchema,
});

export const updatePostCommentResponseSchema = z.object({
  comment: postCommentSchema,
});

export const deletePostCommentResponseSchema = z.object({
  ok: z.literal(true),
  post: postSchema,
});

export const pollVoteRequestSchema = z
  .object({
    optionPublicId: z.string().uuid(),
  })
  .strict();

export const pollVoteResponseSchema = z.object({
  post: postSchema,
});

export const mentionSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(32),
  limit: z.coerce.number().int().min(1).max(10).default(8),
});

export const mentionSearchResponseSchema = z.object({
  users: z.array(postAuthorSchema),
});

export type PostScope = z.infer<typeof postScopeSchema>;
export type PostVisibility = z.infer<typeof postVisibilitySchema>;
export type CreatePostRequest = z.infer<typeof createPostRequestSchema>;
export type UpdateOrganizationPostRequest = z.infer<typeof updateOrganizationPostRequestSchema>;
export type FeedQuery = z.infer<typeof feedQuerySchema>;
export type PostCommentsQuery = z.infer<typeof postCommentsQuerySchema>;
export type PostComment = z.infer<typeof postCommentSchema>;
export type FeedResponse = z.infer<typeof feedResponseSchema>;
export type UploadPostMediaResponse = z.infer<typeof uploadPostMediaResponseSchema>;
export type UploadPostMediaQuery = z.infer<typeof uploadPostMediaQuerySchema>;
export type CreatePostCommentRequest = z.infer<typeof createPostCommentRequestSchema>;
export type UpdatePostCommentRequest = z.infer<typeof updatePostCommentRequestSchema>;
export type PostCommentsResponse = z.infer<typeof postCommentsResponseSchema>;
export type EligibleEvent = z.infer<typeof eligibleEventSchema>;
export type PostEligibilityResponse = z.infer<typeof postEligibilityResponseSchema>;
export type InterestOption = z.infer<typeof interestOptionSchema>;
export type PostEvent = z.infer<typeof postEventSchema>;
export type PostFriendTag = z.infer<typeof postFriendTagSchema>;
export type PostBusinessTag = z.infer<typeof postBusinessTagSchema>;
export type PostTagSearchQuery = z.infer<typeof postTagSearchQuerySchema>;
import { newsPostMetadataSchema, type NewsPostMetadata } from './news.js';
