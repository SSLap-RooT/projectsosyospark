import type { ReactNode } from 'react';
import type { SessionUser } from '@sosyospark/contracts';
import { postEligibilityResponseSchema } from '@sosyospark/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { ProfileEditForm } from '../auth/profile-edit-form';
import { updateProfile } from '../auth/api';
import type * as AuthApi from '../auth/api';
import { fetchMemberInterests, updateMemberInterests } from '../survey/survey-api';
import type { PostComposerProps } from './post-composer';
import { createPost } from './feed-api';
import { EventFeedComposer } from './event-feed-composer';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('../survey/survey-api', () => ({
  fetchMemberInterests: vi.fn(),
  updateMemberInterests: vi.fn(),
}));
vi.mock('../auth/api', async (original) => ({
  ...(await original<typeof AuthApi>()),
  updateProfile: vi.fn(),
}));
vi.mock('./feed-api', () => ({ createPost: vi.fn(), uploadPostMedia: vi.fn() }));
vi.mock('./post-composer', () => ({
  PostComposer: ({ placeholder, onSubmit }: PostComposerProps) => (
    <button
      onClick={() =>
        void onSubmit({
          body: 'Hiking',
          mediaTokens: [],
          friendTagUserIds: [],
          businessTagPublicIds: [],
          scope: 'district',
          visibility: 'same_city',
        })
      }
    >
      {placeholder}
    </button>
  ),
}));

const messages = getMessages('tr');
const user: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'member@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: true,
  location: null,
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'member@example.com',
    username: 'hikingmember',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada',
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
const hiking = {
  publicId: '00000000-0000-4000-8000-000000000002',
  slug: 'hiking',
  name: 'Doğa yürüyüşü',
};
const music = { publicId: '00000000-0000-4000-8000-000000000003', slug: 'music', name: 'Müzik' };
const catalog = [hiking, music].map((interest, index) => ({
  ...interest,
  categoryPublicId: '00000000-0000-4000-8000-000000000004',
  categoryName: 'Hobiler',
  selected: index === 0,
}));
function eligibility(interests = [hiking], used = 0) {
  return postEligibilityResponseSchema.parse({
    canPost: interests.length > 0 && used === 0,
    reason: null,
    interests,
    interestPostsToday: used,
    interestPostsDailyLimit: 1,
  });
}
function composer(value = eligibility()) {
  return render(
    <EventFeedComposer
      messages={messages}
      locale="tr"
      user={user}
      eligibility={value}
      loading={false}
      error={null}
      onRetry={vi.fn()}
      onCreated={vi.fn().mockResolvedValue(undefined)}
    />,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchMemberInterests).mockResolvedValue(catalog);
  vi.mocked(updateMemberInterests).mockResolvedValue(catalog);
  vi.mocked(updateProfile).mockResolvedValue(user);
});

describe('daily free posting entry point', () => {
  it('shows the daily allowance and profile setup even with no event or selected interest', () => {
    composer(eligibility([]));
    expect(screen.getByRole('status')).toHaveTextContent('1 / 1');
    expect(
      screen.getByRole('link', { name: messages.feed.composeManageInterests }),
    ).toHaveAttribute('href', '/profil/duzenle');
    expect(screen.getByText(messages.feed.composeInterestSetup)).toBeInTheDocument();
    expect(screen.queryByText(messages.feed.lockedTitle)).not.toBeInTheDocument();
  });
  it('allows posting with the selected interest without an event', async () => {
    composer();
    fireEvent.click(screen.getByRole('button', { name: /Doğa yürüyüşü/ }));
    fireEvent.click(screen.getByRole('button', { name: messages.feed.composeInterestPlaceholder }));
    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith(
        expect.objectContaining({
          interestPublicId: hiking.publicId,
          showInFeed: true,
          body: 'Hiking',
        }),
      ),
    );
  });
  it('displays the used allowance and disables posting after the daily quota is exhausted', () => {
    composer(eligibility([hiking], 1));
    expect(screen.getByRole('status')).toHaveTextContent('0 / 1');
    expect(screen.getByRole('button', { name: /Doğa yürüyüşü/ })).toBeDisabled();
  });
});

describe('profile interest management', () => {
  it('loads selected interests and persists additions/removals', async () => {
    render(<ProfileEditForm locale="tr" messages={messages} user={user} cancelHref={null} />);
    const selected = await screen.findByRole('checkbox', { name: hiking.name });
    expect(selected).toBeChecked();
    expect(screen.getByRole('checkbox', { name: music.name })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: music.name }));
    fireEvent.click(selected);
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    await waitFor(() => expect(updateMemberInterests).toHaveBeenCalledWith([music.publicId]));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
  });
  it('does not save an empty interest selection', async () => {
    render(<ProfileEditForm locale="tr" messages={messages} user={user} cancelHref={null} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: hiking.name }));
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    expect(await screen.findByText(messages.profile.interestsRequired)).toBeInTheDocument();
    expect(updateMemberInterests).not.toHaveBeenCalled();
    expect(updateProfile).not.toHaveBeenCalled();
  });
});
