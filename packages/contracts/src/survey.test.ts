import { describe, expect, it } from 'vitest';
import {
  adminInterestPatchRequestSchema,
  interestSchema,
  updateMemberInterestsRequestSchema,
} from './survey.js';

describe('administrator interest contracts', () => {
  it('accepts only mutable fields and trims names without changing identifiers', () => {
    expect(
      adminInterestPatchRequestSchema.parse({
        name: '  Doğa Yürüyüşü  ',
        active: false,
        position: 0,
      }),
    ).toEqual({ name: 'Doğa Yürüyüşü', active: false, position: 0 });
    expect(adminInterestPatchRequestSchema.parse({ active: true })).toEqual({ active: true });
  });

  it.each([
    { name: '' },
    { name: '  ' },
    { name: 'a' },
    { name: 'a'.repeat(121) },
    { name: null },
    { active: 'false' },
    { active: null },
    { position: -1 },
    { position: 10001 },
    { position: 1.5 },
    { position: '2' },
    { slug: 'new-slug' },
    { id: 'internal-id' },
    { publicId: '00000000-0000-4000-8000-000000000001' },
    { categoryPublicId: '00000000-0000-4000-8000-000000000001' },
  ])('rejects invalid or immutable input %j', (input) => {
    expect(adminInterestPatchRequestSchema.safeParse(input).success).toBe(false);
  });

  it('keeps usage optional for compatibility but validates supplied counts', () => {
    const item = {
      publicId: '00000000-0000-4000-8000-000000000001',
      categoryPublicId: '00000000-0000-4000-8000-000000000002',
      slug: 'hiking',
      name: 'Doğa Yürüyüşü',
      active: true,
      position: 0,
    };
    expect(interestSchema.safeParse(item).success).toBe(true);
    expect(
      interestSchema.safeParse({
        ...item,
        usage: { surveyOptions: 1, userScores: 0, recommendationLinks: 2 },
      }).success,
    ).toBe(true);
    expect(
      interestSchema.safeParse({
        ...item,
        usage: { surveyOptions: -1, userScores: 0, recommendationLinks: 2 },
      }).success,
    ).toBe(false);
  });
});

describe('member interest contracts', () => {
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';

  it('accepts unique selections and allows skipping all optional interests', () => {
    expect(
      updateMemberInterestsRequestSchema.parse({ interestPublicIds: [first, second] }),
    ).toEqual({ interestPublicIds: [first, second] });
  });

  it('accepts every distinct interest regardless of the size of the catalog', () => {
    const interestPublicIds = Array.from(
      { length: 1013 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    expect(
      updateMemberInterestsRequestSchema.parse({ interestPublicIds }).interestPublicIds,
    ).toEqual(interestPublicIds);
  });

  it('rejects duplicates, invalid identifiers and unknown fields', () => {
    expect(updateMemberInterestsRequestSchema.safeParse({ interestPublicIds: [] }).success).toBe(
      true,
    );
    expect(
      updateMemberInterestsRequestSchema.safeParse({ interestPublicIds: [first, first] }).success,
    ).toBe(false);
    expect(
      updateMemberInterestsRequestSchema.safeParse({ interestPublicIds: [first, 'invalid'] })
        .success,
    ).toBe(false);
    expect(
      updateMemberInterestsRequestSchema.safeParse({ interestPublicIds: [first], admin: true })
        .success,
    ).toBe(false);
  });
});
