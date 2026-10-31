import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SessionUser, Story } from '@sosyospark/contracts';
import { getMessages } from '../locale';
import { StoryStrip } from './story-strip';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const messages = getMessages('tr');

const user: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'samet@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: true,
  location: null,
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'samet@example.com',
    username: 'samet',
    firstName: 'Samet',
    lastName: 'Kaya',
    displayName: 'Samet',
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

function story(publicId: string, authorUserId = user.id): Story {
  return {
    publicId,
    author: {
      userId: authorUserId,
      username: authorUserId === user.id ? 'samet' : 'ada',
      displayName: authorUserId === user.id ? 'Samet' : 'Ada',
      avatarKey: null,
    },
    visibility: 'public',
    text: null,
    media: {
      id: '00000000-0000-4000-8000-000000000010',
      mimeType: 'image/png',
      width: 720,
      height: 1280,
      sizeBytes: 1200,
      url: `/api/v1/stories/${publicId}/media/00000000-0000-4000-8000-000000000010`,
    },
    viewerCount: 0,
    viewedByViewer: true,
    viewerCanDelete: authorUserId === user.id,
    likeCount: 0,
    likedByViewer: false,
    savedByViewer: false,
    createdAt: '2026-08-15T10:00:00.000Z',
    expiresAt: '2026-08-16T10:00:00.000Z',
  };
}

describe('StoryStrip', () => {
  it('renders one card per author and shows the active count', () => {
    const stories = [
      story('10000000-0000-4000-8000-000000000004'),
      story('10000000-0000-4000-8000-000000000003'),
      story('10000000-0000-4000-8000-000000000002'),
      story('10000000-0000-4000-8000-000000000001'),
    ];

    render(
      <StoryStrip
        messages={messages}
        locale="tr"
        stories={stories}
        user={user}
        uploading={false}
        activeCount={4}
        onPick={() => undefined}
      />,
    );

    expect(screen.getAllByText('Samet')).toHaveLength(1);
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.queryByText('4 / 5 aktif hikâyen var')).not.toBeInTheDocument();
    expect(screen.queryByText(messages.feed.storyLimitReached)).toBeNull();
  });

  it('scrolls through arrow buttons and the keyboard while preserving story destinations', () => {
    const media = vi.fn().mockReturnValue({ matches: true });
    const previous = window.matchMedia;
    window.matchMedia = media;
    const { container } = render(
      <StoryStrip
        messages={messages}
        locale="tr"
        stories={[story('10000000-0000-4000-8000-000000000001')]}
        user={user}
        uploading={false}
        onPick={() => undefined}
      />,
    );
    const rail = container.querySelector('.stories__track') as HTMLDivElement;
    const scroll = vi.fn();
    rail.scrollBy = scroll;
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki hikâyeler' }));
    expect(scroll).toHaveBeenLastCalledWith({ left: 180, behavior: 'instant' });
    fireEvent.keyDown(rail, { key: 'ArrowLeft' });
    expect(scroll).toHaveBeenLastCalledWith({ left: -180, behavior: 'instant' });
    expect(rail.querySelector('a')).toHaveAttribute(
      'href',
      expect.stringContaining('10000000-0000-4000-8000-000000000001'),
    );
    window.matchMedia = previous;
  });

  it('blocks new uploads at the active story limit', () => {
    render(
      <StoryStrip
        messages={messages}
        locale="tr"
        stories={[story('10000000-0000-4000-8000-000000000001')]}
        user={user}
        uploading={false}
        activeCount={5}
        onPick={() => undefined}
      />,
    );

    expect(screen.getByLabelText(messages.shell.addStory)).toBeDisabled();
    expect(screen.getByText(messages.feed.storyLimitReached)).toBeInTheDocument();
  });
});
