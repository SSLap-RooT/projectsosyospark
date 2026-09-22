import { describe, expect, it } from 'vitest';
import {
  broadcastInputSchema,
  contactRequestSchema,
  manualAdInputSchema,
} from './platform-support.js';

describe('platform support contracts', () => {
  it('requires explicit confirmation and an idempotency key for broadcasts', () => {
    const input = {
      subject: 'Notice',
      body: 'Platform update',
      idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      confirmed: true,
    };
    expect(broadcastInputSchema.safeParse(input).success).toBe(true);
    expect(broadcastInputSchema.safeParse({ ...input, confirmed: false }).success).toBe(false);
    expect(broadcastInputSchema.safeParse({ ...input, idempotencyKey: '' }).success).toBe(false);
    expect(broadcastInputSchema.safeParse({ ...input, subject: '   ' }).success).toBe(false);
    expect(broadcastInputSchema.safeParse({ ...input, body: 'x'.repeat(8001) }).success).toBe(
      false,
    );
  });
  it('validates contact topics, email and message size', () => {
    const input = {
      topic: 'advertising',
      email: 'contact@example.test',
      subject: 'Advertising',
      body: 'Please contact our business.',
    };
    expect(contactRequestSchema.safeParse(input).success).toBe(true);
    expect(contactRequestSchema.safeParse({ ...input, email: 'invalid' }).success).toBe(false);
    expect(contactRequestSchema.safeParse({ ...input, topic: 'unknown' }).success).toBe(false);
    expect(contactRequestSchema.safeParse({ ...input, body: '   ' }).success).toBe(false);
  });
  it('does not accept client-supplied prices or geographic IDs for manual ads', () => {
    const input = {
      organizationProfilePublicId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      title: 'Business ad',
      body: 'Local business',
      targetScope: 'district',
      active: false,
    };
    expect(manualAdInputSchema.safeParse(input).success).toBe(true);
    expect(manualAdInputSchema.safeParse({ ...input, priceKurus: '100' }).success).toBe(false);
    expect(
      manualAdInputSchema.safeParse({ ...input, provinceId: input.organizationProfilePublicId })
        .success,
    ).toBe(false);
  });
});
