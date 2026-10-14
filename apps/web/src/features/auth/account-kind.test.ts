import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@sosyospark/contracts';
import { postLoginPath, resolvePostLoginPath } from './account-kind';

const member: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ada@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: true,
  accountKind: 'member',
  managedOrganization: null,
  platformRole: 'standard_user',
  interestSurveyCompleted: false,
  interestSurveyRequired: false,
  location: {
    userId: '00000000-0000-4000-8000-000000000001',
    provinceId: '00000000-0000-4000-8000-000000000002',
    districtId: '00000000-0000-4000-8000-000000000003',
    provinceSlug: 'antalya',
    districtSlug: 'muratpasa',
    provinceName: 'Antalya',
    districtName: 'Muratpaşa',
    locationChangedAt: '2026-08-02T00:00:00.000Z',
    nextLocationChangeAt: '2026-09-01T00:00:00.000Z',
    canChangeLocation: false,
    remainingWaitSeconds: 1,
  },
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'ada@example.com',
    username: 'ada',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada Lovelace',
    hideLastName: false,
    bio: null,
    avatarKey: null,
    avatarUrl: null,
    memberSince: '2026-01-01T00:00:00.000Z',
    themePreference: 'light',
  },
  premium: {
    isPremium: false,
    premiumExpiresAt: null,
    groupCreationLimit: 3,
    postMediaLimit: 4,
    standardGroupCreationLimit: 3,
    premiumGroupCreationLimit: 10,
    standardPostMediaLimit: 4,
    premiumPostMediaLimit: 4,
    showcaseEnabled: false,
    dailyStoryLimit: 2,
    adFree: false,
  },
};

describe('post-login account kind routing', () => {
  it('sends new members with a location to the interest survey', () => {
    expect(postLoginPath({ ...member, interestSurveyRequired: true }, 'tr')).toBe(
      '/onboarding/ilgi-alanlari',
    );
  });

  it('sends business and institution accounts to their panels', () => {
    expect(postLoginPath({ ...member, accountKind: 'business' }, 'tr')).toBe('/isletme-paneli');
    expect(postLoginPath({ ...member, accountKind: 'institution' }, 'en')).toBe(
      '/en/institution-panel',
    );
  });

  it('ignores member return URLs for operator accounts', () => {
    expect(resolvePostLoginPath({ ...member, accountKind: 'business' }, 'tr', '/arkadaslar')).toBe(
      '/isletme-paneli',
    );
  });
});
