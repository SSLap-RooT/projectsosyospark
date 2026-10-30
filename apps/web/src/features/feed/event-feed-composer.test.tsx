import type { ComponentProps } from 'react';
import type { SessionUser } from '@sosyospark/contracts';
import { postEligibilityResponseSchema } from '@sosyospark/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { InterestSettingsForm } from '../settings/interest-settings-form';
import { updateProfile } from '../auth/api';
import type * as AuthApi from '../auth/api';
import { fetchMemberInterests, updateMemberInterests } from '../survey/survey-api';
import type { PostComposerProps } from './post-composer';
import { createPost, fetchPostEligibility } from './feed-api';
import { EventFeedComposer } from './event-feed-composer';
import { ComposeProvider, useCompose } from './compose-sheet';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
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
vi.mock('./feed-api', () => ({
  createPost: vi.fn(),
  uploadPostMedia: vi.fn(),
  fetchPostEligibility: vi.fn(),
}));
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
  mandatory: false,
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
  vi.mocked(fetchPostEligibility).mockResolvedValue(value);
  return render(
    <ComposeProvider messages={messages} locale="tr" user={user}>
      <EventFeedComposer
        messages={messages}
        locale="tr"
        user={user}
        eligibility={value}
        loading={false}
        error={null}
        onRetry={vi.fn()}
        onCreated={vi.fn().mockResolvedValue(undefined)}
      />
    </ComposeProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchMemberInterests).mockResolvedValue(catalog);
  vi.mocked(updateMemberInterests).mockResolvedValue(catalog);
  vi.mocked(updateProfile).mockResolvedValue(user);
});

describe('daily free posting entry point', () => {
  it('opens the sharing options in a dialog from the desktop card', async () => {
    composer(eligibility([hiking, music]));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Haber paylaşımı/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: messages.feed.composerOpen }));
    expect(await screen.findByRole('button', { name: /Haber paylaşımı/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Etkinlik paylaşımı/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Serbest paylaşım/ })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('keeps the feed card free of allowance and interest-management controls', async () => {
    composer(eligibility([]));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: messages.feed.composeManageInterests }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: messages.feed.composerOpen }));
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    await screen.findByRole('dialog');
    await screen.findByText(messages.feed.composeInterestSetup);
    expect(screen.getByText(messages.feed.composeInterestSetup)).toBeInTheDocument();
    expect(screen.queryByText(messages.feed.lockedTitle)).not.toBeInTheDocument();
  });
  it('allows posting with the selected interest without an event', async () => {
    composer();
    fireEvent.click(screen.getByRole('button', { name: messages.feed.composerOpen }));
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    fireEvent.click(await screen.findByRole('radio', { name: hiking.name }));
    expect(
      screen.queryByRole('button', { name: messages.feed.composeInterestPlaceholder }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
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
  it('keeps quota enforcement inside the composer when the feed allowance is hidden', async () => {
    composer(eligibility([hiking], 1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: messages.feed.composerOpen }));
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    expect(await screen.findByRole('radio', { name: hiking.name })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Devam et' })).toBeDisabled();
  });
});

function OpenMobileComposer() {
  const compose = useCompose();
  return <button onClick={() => compose?.openCompose()}>Open mobile composer</button>;
}

describe('mobile free posting', () => {
  function openMobile(value = eligibility()) {
    vi.mocked(fetchPostEligibility).mockResolvedValue(value);
    render(
      <ComposeProvider messages={messages} locale="tr" user={user}>
        <OpenMobileComposer />
      </ComposeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open mobile composer' }));
  }
  it('offers interests without events and submits a free post from the mobile sheet', async () => {
    openMobile();
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    fireEvent.click(await screen.findByRole('radio', { name: hiking.name }));
    fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
    expect(screen.queryByText(messages.feed.composeEmptyTitle)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: messages.feed.composeInterestPlaceholder }));
    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith(
        expect.objectContaining({ interestPublicId: hiking.publicId, showInFeed: true }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('disables exhausted interests in the mobile sheet too', async () => {
    openMobile(eligibility([hiking], 1));
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    expect(await screen.findByRole('radio', { name: hiking.name })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('0 / 1');
  });
  it('returns from an interest composer to the list', async () => {
    openMobile();
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    fireEvent.click(await screen.findByRole('radio', { name: hiking.name }));
    fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
    fireEvent.click(screen.getByRole('button', { name: 'İlgi alanını değiştir' }));
    expect(screen.getByRole('radio', { name: hiking.name })).toBeInTheDocument();
  });
  it('separates free sharing from events and explains when no verified event exists', async () => {
    openMobile();
    fireEvent.click(await screen.findByRole('button', { name: /Etkinlik paylaşımı/ }));
    expect(screen.getByText(/katılımı onaylanmış bir etkinlik bulunmuyor/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: hiking.name })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Geri' }));
    expect(screen.getByRole('button', { name: /Serbest paylaşım/ })).toBeInTheDocument();
  });
  it('closes the sheet when navigating to interest management', async () => {
    openMobile();
    fireEvent.click(await screen.findByRole('button', { name: /Serbest paylaşım/ }));
    const link = await screen.findByRole('link', { name: messages.feed.composeManageInterests });
    expect(link).toHaveAttribute('href', '/profil/ilgi-alanlari');
    // Avoid jsdom navigation; the click handler should still close the modal.
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('profile interest management', () => {
  it('locks required interests and allows twelve optional interests in addition', async () => {
    const required = { ...catalog[0]!, mandatory: true, selected: true };
    const optional = Array.from({ length: 13 }, (_, index) => ({
      ...catalog[1]!,
      publicId: `optional-${index}`,
      name: `İlgi ${index}`,
      selected: index < 12,
    }));
    vi.mocked(fetchMemberInterests).mockResolvedValue([required, ...optional]);
    render(<InterestSettingsForm locale="tr" messages={messages} />);
    fireEvent.click(await screen.findByRole('button', { name: /Hobiler/ }));
    expect(screen.getByRole('checkbox', { name: /Doğa yürüyüşü/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Doğa yürüyüşü/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'İlgi 12' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'İlgi 0' }));
    expect(screen.getByRole('checkbox', { name: 'İlgi 12' })).toBeEnabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'İlgi 12' }));
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    await waitFor(() =>
      expect(updateMemberInterests).toHaveBeenCalledWith(
        optional.slice(1).map((item) => item.publicId),
      ),
    );
  });

  it('refreshes the personalized feed only after a successful save', async () => {
    const listener = vi.fn();
    window.addEventListener('member-interests-updated', listener);
    vi.mocked(updateMemberInterests).mockRejectedValueOnce(new Error('network'));
    render(<InterestSettingsForm locale="tr" messages={messages} />);
    fireEvent.click(await screen.findByRole('button', { name: /Hobiler/ }));
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    await screen.findByRole('alert');
    expect(listener).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    await waitFor(() => expect(listener).toHaveBeenCalledOnce());
    window.removeEventListener('member-interests-updated', listener);
  });
  it('loads selected interests and persists additions/removals', async () => {
    render(<InterestSettingsForm locale="tr" messages={messages} />);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /Hobiler/ }));
    const selected = await screen.findByRole('checkbox', { name: hiking.name });
    expect(selected).toBeChecked();
    expect(screen.getByRole('checkbox', { name: music.name })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: music.name }));
    fireEvent.click(selected);
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    await waitFor(() => expect(updateMemberInterests).toHaveBeenCalledWith([music.publicId]));
    expect(updateProfile).not.toHaveBeenCalled();
  });
  it('allows removing all optional interests', async () => {
    render(<InterestSettingsForm locale="tr" messages={messages} />);
    fireEvent.click(await screen.findByRole('button', { name: /Hobiler/ }));
    fireEvent.click(await screen.findByRole('checkbox', { name: hiking.name }));
    fireEvent.click(screen.getByRole('button', { name: messages.profile.saveSubmit }));
    await waitFor(() => expect(updateMemberInterests).toHaveBeenCalledWith([]));
    expect(updateProfile).not.toHaveBeenCalled();
  });
});
