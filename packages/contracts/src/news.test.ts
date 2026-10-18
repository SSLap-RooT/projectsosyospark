import { describe, expect, it } from 'vitest';
import {
  newsDecisionSchema,
  newsListQuerySchema,
  newsSubmissionSchema,
  reporterListQuerySchema,
} from './news.js';

const payload = {
  title: 'Yerel bir haber',
  body: 'Haber metni',
  mediaTokens: ['00000000-0000-4000-8000-000000000001'],
  originalMediaConfirmed: true,
};

describe('news contracts', () => {
  it('requires explicit ownership, media and strict server-owned location / status fields', () => {
    expect(newsSubmissionSchema.safeParse(payload).success).toBe(true);
    for (const change of [
      { originalMediaConfirmed: false },
      { mediaTokens: [] },
      { mediaTokens: [...payload.mediaTokens, ...payload.mediaTokens] },
      { provinceId: payload.mediaTokens[0] },
      { status: 'approved' },
      { title: 'xx' },
    ]) {
      expect(newsSubmissionSchema.safeParse({ ...payload, ...change }).success).toBe(false);
    }
  });
  it('requires a reason and explicit revision for moderation', () => {
    expect(
      newsDecisionSchema.safeParse({
        decision: 'approve',
        reason: 'Kontrol edildi.',
        expectedRevision: 1,
      }).success,
    ).toBe(true);
    expect(
      newsDecisionSchema.safeParse({ decision: 'approve', reason: 'ok', expectedRevision: 1 })
        .success,
    ).toBe(false);
    expect(
      newsDecisionSchema.safeParse({ decision: 'approve', reason: 'Kontrol edildi.' }).success,
    ).toBe(false);
  });
  it('bounds list requests and validates status filters', () => {
    expect(newsListQuerySchema.parse({ status: 'pending' }).limit).toBe(20);
    expect(newsListQuerySchema.safeParse({ status: 'invalid' }).success).toBe(false);
    expect(reporterListQuerySchema.safeParse({ limit: 1000 }).success).toBe(false);
    expect(reporterListQuerySchema.safeParse({ offset: -1 }).success).toBe(false);
  });
});
