import type { SessionUser } from '@sosyospark/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getMessages, type Locale } from '../locale';
import { ProfileView } from './profile-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('../feed/profile-posts', () => ({ ProfilePosts: () => null }));

const user: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'profile@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: false,
  location: null,
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'profile@example.com',
    username: 'profile-test',
    firstName: 'Profile',
    lastName: 'Test',
    displayName: 'Profile Test',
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
  accountKind: 'member',
  managedOrganization: null,
  platformRole: 'standard_user',
  interestSurveyCompleted: false,
  interestSurveyRequired: false,
};

describe('profile photo controls', () => {
  it.each([
    ['tr', 'Profil fotoğrafı', 'Kapak fotoğrafı', 'Kapak fotoğrafını değiştir'],
    ['en', 'Profile photo', 'Cover photo', 'Change cover photo'],
    ['de', 'Profilfoto', 'Titelbild', 'Titelbild ändern'],
  ] satisfies Array<[Locale, string, string, string]>)(
    'removes obsolete guidance headings and keeps both upload controls in %s',
    (locale, avatarHeading, coverHeading, coverAction) => {
      const root = document.createElement('div');
      root.innerHTML = renderToStaticMarkup(
        <ProfileView locale={locale} messages={getMessages(locale)} user={user} />,
      );

      expect(
        [...root.querySelectorAll('*')].some(
          (element) =>
            element.textContent === avatarHeading || element.textContent === coverHeading,
        ),
      ).toBe(false);
      expect(root.querySelector('.ss-form__grid')).toBeNull();
      expect(root.querySelector('.profile__cover-edit')?.textContent).toContain(coverAction);
      for (const selector of ['.profile__avatar-edit', '.profile__cover-edit']) {
        const input = root.querySelector(`${selector} input[type="file"]`);
        expect(input).not.toBeNull();
        expect(input).not.toHaveAttribute('aria-describedby');
        expect(input).not.toBeDisabled();
      }
    },
  );
});
