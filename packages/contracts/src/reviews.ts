import { z } from 'zod';

export const reviewTargetSchema = z.enum(['event', 'business']);
export const reviewInputSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    body: z
      .string()
      .trim()
      .min(3)
      .max(2000)
      .refine((body) => Array.from(body).length >= 3, { message: 'TOO_SMALL' }),
  })
  .strict();
export const createReviewSchema = reviewInputSchema.extend({ target: reviewTargetSchema }).strict();
export const reviewsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(30).default(20),
    cursor: z.string().uuid().optional(),
  })
  .strict();
export const reviewBusinessSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
});
export const reviewSchema = z.object({
  publicId: z.string().uuid(),
  target: reviewTargetSchema,
  rating: z.number().int().min(1).max(5),
  body: z.string(),
  author: z.object({ username: z.string(), displayName: z.string() }),
  event: z.object({ slug: z.string(), title: z.string() }),
  business: reviewBusinessSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  viewerCanEdit: z.boolean(),
  viewerCanDelete: z.boolean(),
  viewerCanReport: z.boolean(),
});
export const reviewSummarySchema = z.object({
  count: z.number().int().nonnegative(),
  average: z.number().min(0).max(5),
});
export const reviewEligibilitySchema = z.object({
  canReviewEvent: z.boolean(),
  canReviewBusiness: z.boolean(),
  reason: z.enum([
    'eligible',
    'event_not_ended',
    'attendance_not_verified',
    'event_unavailable',
    'business_unavailable',
  ]),
});
export const eventReviewsResponseSchema = z.object({
  reviews: z.array(reviewSchema),
  summary: reviewSummarySchema,
  nextCursor: z.string().uuid().nullable(),
  eligibility: reviewEligibilitySchema,
  ownReviews: z.object({ event: reviewSchema.nullable(), business: reviewSchema.nullable() }),
  business: reviewBusinessSchema.nullable(),
});
export const businessReviewsResponseSchema = z.object({
  reviews: z.array(reviewSchema),
  summary: reviewSummarySchema,
  nextCursor: z.string().uuid().nullable(),
  eligibleEvents: z.array(
    z.object({ slug: z.string(), title: z.string(), reviewPublicId: z.string().uuid().nullable() }),
  ),
});
export const reviewResponseSchema = z.object({ review: reviewSchema });
export type Review = z.infer<typeof reviewSchema>;
export type ReviewInput = z.infer<typeof reviewInputSchema>;
export type CreateReview = z.infer<typeof createReviewSchema>;
export type ReviewsQuery = z.infer<typeof reviewsQuerySchema>;
export type EventReviewsResponse = z.infer<typeof eventReviewsResponseSchema>;
export type BusinessReviewsResponse = z.infer<typeof businessReviewsResponseSchema>;
