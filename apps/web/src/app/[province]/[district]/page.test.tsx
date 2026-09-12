import { describe, expect, it, vi } from 'vitest';

const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);

const memberUser = vi.hoisted(() => ({
  id: '00000000-0000-4000-8000-000000000001',
  email: 'user@example.com',
  status: 'active' as const,
  emailVerified: false,
  hasLocation: true,
  accountKind: 'member' as const,
  managedOrganization: null,
  platformRole: 'standard_user' as const,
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
    username: 'local_user',
    firstName: 'Local',
    lastName: 'User',
    displayName: 'Local User',
    hideLastName: false,
    bio: null,
    avatarKey: null,
    memberSince: '2026-08-02T00:00:00.000Z',
    email: 'user@example.com',
    themePreference: 'light' as const,
  },
}));

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  redirect: redirectMock,
}));

vi.mock('../../../features/auth/require-auth', () => ({
  requireAuth: vi.fn(async () => memberUser),
  requireMember: vi.fn(async () => memberUser),
}));

import DistrictShellPage from './page';

describe('district feed route scope redirect', () => {
  it('14. redirects a mismatched province/district URL to the active ViewerScope location', async () => {
    await expect(
      DistrictShellPage({ params: Promise.resolve({ province: 'izmir', district: 'konak' }) }),
    ).rejects.toThrow('REDIRECT:/antalya/muratpasa');

    expect(redirectMock).toHaveBeenCalledWith('/antalya/muratpasa');
  });
});
