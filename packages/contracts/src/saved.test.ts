import { describe, expect, it } from 'vitest';
import { savedStatusBatchRequestSchema, savedStatusBatchResponseSchema } from './saved.js';

const publicId = '11111111-1111-4111-8111-111111111111';

describe('saved status batch contracts', () => {
  it('accepts mobile-friendly status targets and rejects oversized batches', () => {
    expect(
      savedStatusBatchRequestSchema.parse({
        items: [{ entityType: 'post', publicId }],
      }),
    ).toEqual({ items: [{ entityType: 'post', publicId }] });

    expect(
      savedStatusBatchRequestSchema.safeParse({
        items: Array.from({ length: 101 }, () => ({ entityType: 'post', publicId })),
      }).success,
    ).toBe(false);
  });

  it('returns the normalized target with its status', () => {
    expect(
      savedStatusBatchResponseSchema.parse({
        statuses: [{ entityType: 'post', publicId, saved: true }],
      }),
    ).toEqual({ statuses: [{ entityType: 'post', publicId, saved: true }] });
  });
});
