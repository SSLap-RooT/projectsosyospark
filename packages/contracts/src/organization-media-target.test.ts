import { describe, expect, it } from 'vitest';
import { organizationProfileTargetQuerySchema } from './organizations.js';

describe('organization media profile target', () => {
  it('keeps an omitted target backward compatible', () => {
    expect(organizationProfileTargetQuerySchema.parse({})).toEqual({});
  });
  it('accepts one explicit profile UUID', () => {
    const profilePublicId = '00000000-0000-4000-8000-000000000001';
    expect(organizationProfileTargetQuerySchema.parse({ profilePublicId })).toEqual({
      profilePublicId,
    });
  });
  it.each([['not-a-profile'], [''], [['00000000-0000-4000-8000-000000000001']], [null]])(
    'rejects malformed/ambiguous profile input %j',
    (profilePublicId) => {
      expect(organizationProfileTargetQuerySchema.safeParse({ profilePublicId }).success).toBe(
        false,
      );
    },
  );
  it('rejects caller-supplied role or identity claims', () => {
    expect(
      organizationProfileTargetQuerySchema.safeParse({
        role: 'owner',
        userId: '00000000-0000-4000-8000-000000000001',
      }).success,
    ).toBe(false);
  });
});
