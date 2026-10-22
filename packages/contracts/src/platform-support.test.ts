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
  it('validates ticket topics and message size and rejects an email field', () => {
    const input = {
      topic: 'advertising',
      subject: 'Advertising',
      body: 'Please contact our business.',
    };
    expect(contactRequestSchema.safeParse(input).success).toBe(true);
    expect(contactRequestSchema.safeParse({ ...input, email: 'invalid' }).success).toBe(false);
    expect(contactRequestSchema.safeParse({ ...input, topic: 'unknown' }).success).toBe(false);
    expect(contactRequestSchema.safeParse({ ...input, body: '   ' }).success).toBe(false);
  });
  it('accepts explicit ad regions but rejects prices and districts on province ads', () => {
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
    ).toBe(true);
    expect(
      manualAdInputSchema.safeParse({
        ...input,
        targetScope: 'province',
        districtId: input.organizationProfilePublicId,
      }).success,
    ).toBe(false);
  });
  it('allows external ads without a business when a target URL is set', () => {
    const base = {
      title: 'External ad',
      body: 'Sourced externally',
      active: true,
    };
    const withUrl = {
      ...base,
      targetScope: 'custom',
      targetProvinces: ['antalya', 'istanbul'],
      targetUrl: 'https://ornek.example/kampanya',
    };
    const parsed = manualAdInputSchema.safeParse(withUrl);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.targetProvinces).toEqual(['antalya', 'istanbul']);
      expect(parsed.data.targetUrl).toBe('https://ornek.example/kampanya');
    }
    // İşletme de yok hedef bağlantı da yoksa kayıt reddedilir.
    expect(manualAdInputSchema.safeParse({ ...base, targetScope: 'province' }).success).toBe(false);
    // Özel kapsam en az bir il ister.
    expect(manualAdInputSchema.safeParse({ ...withUrl, targetProvinces: [] }).success).toBe(false);
    // Güvensiz protokol reddedilir.
    expect(
      manualAdInputSchema.safeParse({ ...withUrl, targetUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });
});
