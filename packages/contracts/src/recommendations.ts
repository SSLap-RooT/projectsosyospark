import { z } from 'zod';

export const recommendationEntityTypeSchema = z.enum([
  'event',
  'group',
  'person',
  'business',
  'campaign',
]);

export const recommendationSurfaceSchema = z.enum(['discover', 'rail', 'calendar']);

export const recommendationReasonSchema = z.object({
  code: z.enum([
    'interest',
    'friends_joining',
    'similar_participation',
    'local_popular',
    'similar_group',
    'fresh',
    'geography',
  ]),
  label: z.string(),
});

export const recommendationItemSchema = z.object({
  entityType: recommendationEntityTypeSchema,
  publicId: z.string().uuid(),
  slug: z.string().nullable(),
  title: z.string(),
  subtitle: z.string().nullable(),
  avatarUrl: z.string().nullable().optional(),
  score: z.number(),
  reasons: z.array(recommendationReasonSchema),
});

export const recommendationsQuerySchema = z.object({
  surface: recommendationSurfaceSchema.default('discover'),
  entityType: recommendationEntityTypeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(30).default(8),
});

export const recommendationsResponseSchema = z.object({
  items: z.array(recommendationItemSchema),
});

export const hideRecommendationRequestSchema = z
  .object({
    reason: z.enum(['time', 'distance', 'interest']).optional(),
    entityType: recommendationEntityTypeSchema,
    entityPublicId: z.string().uuid(),
  })
  .strict();

export const hideRecommendationResponseSchema = z.object({ ok: z.literal(true) });

export type RecommendationEntityType = z.infer<typeof recommendationEntityTypeSchema>;
export type RecommendationSurface = z.infer<typeof recommendationSurfaceSchema>;
export type RecommendationItem = z.infer<typeof recommendationItemSchema>;
export type RecommendationReason = z.infer<typeof recommendationReasonSchema>;
export type HideRecommendationRequest = z.infer<typeof hideRecommendationRequestSchema>;
export type RecommendationsQuery = z.infer<typeof recommendationsQuerySchema>;
