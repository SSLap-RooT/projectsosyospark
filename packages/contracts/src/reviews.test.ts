import { describe, expect, it } from 'vitest';
import { createReviewSchema, reviewInputSchema, reviewsQuerySchema } from './reviews.js';
import { createModerationReportSchema, moderationActionsByTarget } from './moderation.js';
describe('review contracts', () => {
  it('accepts independent event/business ratings and trims comments', () => {
    for (const target of ['event', 'business'])
      expect(createReviewSchema.parse({ target, rating: 5, body: '  Lovely event  ' })).toEqual({
        target,
        rating: 5,
        body: 'Lovely event',
      });
  });
  it.each([0, 6, 1.5, '5', NaN])('rejects invalid rating %s', (rating) => {
    expect(reviewInputSchema.safeParse({ rating, body: 'Comment' }).success).toBe(false);
  });
  it('rejects empty, huge and spoofed payloads', () => {
    for (const body of ['', '  ', 'ab', 'x'.repeat(2001)])
      expect(reviewInputSchema.safeParse({ rating: 1, body }).success).toBe(false);
    for (const key of ['userId', 'organizationProfileId', 'eventId', 'status', 'verified'])
      expect(
        createReviewSchema.safeParse({
          target: 'business',
          rating: 4,
          body: 'Great',
          [key]: 'forged',
        }).success,
      ).toBe(false);
    expect(reviewsQuerySchema.safeParse({ limit: 999 }).success).toBe(false);
  });
  it('counts Unicode characters consistently with the database minimum', () => {
    expect(reviewInputSchema.safeParse({ rating: 5, body: '😊😊' }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ rating: 5, body: '😊😊😊' }).success).toBe(true);
  });
  it('routes review reports to the existing moderation actions', () => {
    expect(
      createModerationReportSchema.safeParse({
        targetType: 'review',
        targetPublicId: '00000000-0000-4000-8000-000000000001',
        reasonCode: 'spam',
      }).success,
    ).toBe(true);
    expect(moderationActionsByTarget.review).toContain('remove_review');
  });
});
