import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@sosyospark/contracts';
import { getMessages } from '../locale';
import { AppShell } from './app-shell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

// The feed has its own suite; here the only thing under test is *which* body the
// shell picks, so the feed is reduced to a marker.
vi.mock('../feed/feed', () => ({
  FeedExperience: () => <div data-testid="feed-body">feed</div>,
}));

const user: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ada@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: true,
  location: null,
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'ada@example.com',
    username: 'ada',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada Lovelace',
    hideLastName: false,
    birthDate: null,
    bio: null,
    avatarUrl: null,
  },
  platformRole: 'standard_user',
  premium: null,
  interestSurveyRequired: false,
  interestSurveyCompleted: false,
  managedOrganization: null,
  accountKind: 'member',
} as unknown as SessionUser;

describe('AppShell gövde seçimi', () => {
  const messages = getMessages('tr');

  it('girişli kullanıcıya çocuk verilmediğinde akışı render eder', () => {
    // `/` girişli kullanıcı için pazarlama sayfası yerine akış göstermeli:
    // aksi hâlde üst çubuk girişli olsa da sayfa "giriş yapmamış" gibi görünür.
    render(
      <AppShell
        messages={messages}
        province="antalya"
        district="muratpasa"
        active="home"
        user={{ displayName: 'Ada Lovelace', username: 'ada' }}
        feedUser={user}
      />,
    );

    const main = screen.getByRole('main');
    expect(within(main).getByTestId('feed-body')).toBeInTheDocument();
    // Misafir kapısı başlığı girişli kullanıcıya gösterilmez.
    expect(
      within(main).queryByRole('heading', { level: 1, name: messages.auth.experienceTitle }),
    ).toBeNull();
  });

  it('misafire tanıtım kapısını gösterir', () => {
    render(<AppShell messages={messages} province="antalya" district="muratpasa" />);

    const main = screen.getByRole('main');
    expect(
      within(main).getByRole('heading', { level: 1, name: messages.auth.experienceTitle }),
    ).toBeInTheDocument();
    expect(within(main).queryByTestId('feed-body')).toBeNull();
  });
});
