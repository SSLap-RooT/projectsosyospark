import { z } from 'zod';

export const MAX_ACTIVE_STORIES = 5;
export const STORY_TTL_HOURS = 24;
/** Hikaye videoları için üst süre sınırı (saniye). */
export const STORY_VIDEO_MAX_SECONDS = 15;
export const STORY_TEXT_MAX_LENGTH = 50;

export const storyVisibilitySchema = z.enum(['public', 'friends']);

export const createStoryRequestSchema = z
  .object({
    mediaToken: z.string().uuid(),
    visibility: storyVisibilitySchema.default('public'),
    text: z.string().trim().max(STORY_TEXT_MAX_LENGTH).nullable().optional(),
  })
  .strict();

export const storyAuthorSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  displayName: z.string(),
  avatarKey: z.string().nullable(),
});

export const storySchema = z.object({
  publicId: z.string().uuid(),
  author: storyAuthorSchema,
  visibility: storyVisibilitySchema,
  text: z.string().nullable(),
  media: z.object({
    id: z.string().uuid(),
    mimeType: z.string(),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
    sizeBytes: z.number().int().positive(),
    url: z.string(),
  }),
  viewerCount: z.number().int().nonnegative(),
  viewedByViewer: z.boolean(),
  viewerCanDelete: z.boolean(),
  likeCount: z.number().int().nonnegative().default(0),
  likedByViewer: z.boolean().default(false),
  savedByViewer: z.boolean().default(false),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});

export const storyRingSchema = z.object({
  author: storyAuthorSchema,
  storyCount: z.number().int().positive(),
  viewedByViewer: z.boolean(),
  previewUrl: z.string(),
  startPublicId: z.string().uuid(),
  items: z.array(storySchema),
});

export const storyQuotaSchema = z.object({
  activeCount: z.number().int().nonnegative(),
  maxActive: z.number().int().positive(),
  dailyCount: z.number().int().nonnegative().default(0),
  dailyLimit: z.number().int().positive().default(2),
});

export const storyLikeResponseSchema = z.object({
  liked: z.boolean(),
  likeCount: z.number().int().nonnegative(),
});

export const storySaveResponseSchema = z.object({
  saved: z.boolean(),
});

export const storyShareDmRequestSchema = z
  .object({
    recipientUserId: z.string().uuid(),
  })
  .strict();

export const storyArchiveResponseSchema = z.object({
  stories: z.array(storySchema),
  total: z.number().int().nonnegative(),
});

export const storiesResponseSchema = z.object({
  stories: z.array(storySchema),
  rings: z.array(storyRingSchema).default([]),
  quota: storyQuotaSchema.optional(),
});

export const createStoryResponseSchema = z.object({
  story: storySchema,
});

export const getStoryResponseSchema = z.object({
  story: storySchema,
  items: z.array(storySchema).default([]),
});

export const storyViewersResponseSchema = z.object({
  viewers: z.array(
    z.object({
      userId: z.string().uuid(),
      username: z.string(),
      displayName: z.string(),
      avatarKey: z.string().nullable(),
      viewedAt: z.string().datetime(),
    }),
  ),
});

export const storyOkResponseSchema = z.object({
  ok: z.literal(true),
});

export type StoryVisibility = z.infer<typeof storyVisibilitySchema>;
export type CreateStoryRequest = z.infer<typeof createStoryRequestSchema>;
export type StoryAuthor = z.infer<typeof storyAuthorSchema>;
export type Story = z.infer<typeof storySchema>;
export type StoryRing = z.infer<typeof storyRingSchema>;
export type StoryQuota = z.infer<typeof storyQuotaSchema>;
export type StoriesResponse = z.infer<typeof storiesResponseSchema>;
export type StoryLikeResponse = z.infer<typeof storyLikeResponseSchema>;
export type StorySaveResponse = z.infer<typeof storySaveResponseSchema>;
export type StoryShareDmRequest = z.infer<typeof storyShareDmRequestSchema>;
export type StoryArchiveResponse = z.infer<typeof storyArchiveResponseSchema>;

/**
 * Strip item = one user. Playback order is chronological (oldest active first).
 * Unread rings surface before fully-seen rings; the viewer's own ring stays first.
 */
export function groupStoriesIntoRings(stories: Story[], viewerUserId?: string): StoryRing[] {
  const buckets = new Map<string, Story[]>();
  const order: string[] = [];
  for (const story of stories) {
    const authorId = story.author.userId;
    const existing = buckets.get(authorId);
    if (existing) {
      existing.push(story);
      continue;
    }
    buckets.set(authorId, [story]);
    order.push(authorId);
  }

  const rings = order.map((authorId) => toStoryRing(buckets.get(authorId) ?? []));
  if (!viewerUserId) return rings;

  const own = rings.filter((ring) => ring.author.userId === viewerUserId);
  const others = rings.filter((ring) => ring.author.userId !== viewerUserId);
  return [
    ...own,
    ...others.filter((ring) => !ring.viewedByViewer),
    ...others.filter((ring) => ring.viewedByViewer),
  ];
}

function toStoryRing(newestFirst: Story[]): StoryRing {
  const latest = newestFirst[0];
  if (!latest) {
    throw new Error('Cannot group an empty story list');
  }
  const items = [...newestFirst].reverse();
  const start = items.find((story) => !story.viewedByViewer) ?? items[0] ?? latest;
  return {
    author: latest.author,
    storyCount: items.length,
    viewedByViewer: items.every((story) => story.viewedByViewer),
    previewUrl: latest.media.url,
    startPublicId: start.publicId,
    items,
  };
}
