import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ProfileFriendsPanel } from './social-pages';
import { UserFriendsList } from './user-friends-list';
import { fetchUserFriends } from './social-api';
import { getMessages } from '../locale';
import { publicUserPath } from '../auth/routes';
import type { UserSummary } from '@sosyospark/contracts';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('./social-api', () => ({ fetchUserFriends: vi.fn() }));
const messages = getMessages('tr');
const person = (username: string) =>
  ({
    username,
    displayName: username,
    avatar: { kind: 'placeholder', initials: 'A', avatarUrl: null, avatarKey: null },
    location: null,
  }) as UserSummary;
beforeEach(() => vi.mocked(fetchUserFriends).mockReset());
describe('profile friend list', () => {
  it('View All points to the viewed profile and a private preview exposes neither names nor a link', () => {
    const view = render(
      <ProfileFriendsPanel
        locale="tr"
        messages={messages}
        friends={[person('deniz')]}
        username="target"
      />,
    );
    expect(screen.getByRole('link', { name: messages.social.viewAllFriends })).toHaveAttribute(
      'href',
      `${publicUserPath('tr', 'target')}?tab=friends`,
    );
    view.rerender(
      <ProfileFriendsPanel
        locale="tr"
        messages={messages}
        friends={[person('deniz')]}
        friendCount={null}
        username="target"
      />,
    );
    expect(screen.getByText('Arkadaş listesi gizli')).toBeInTheDocument();
    expect(screen.queryByText('deniz')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
  it('loads every page for the target username and clears identities when access is revoked', async () => {
    vi.mocked(fetchUserFriends)
      .mockResolvedValueOnce({ friends: [person('first')], nextCursor: 'next' })
      .mockRejectedValueOnce(Object.assign(new Error('hidden'), { status: 404 }));
    render(<UserFriendsList username="target" locale="tr" messages={messages} />);
    await screen.findByText('first');
    expect(fetchUserFriends).toHaveBeenCalledWith('target', undefined);
    fireEvent.click(screen.getByRole('button', { name: messages.feed.loadMore }));
    await screen.findByText('Arkadaş listesi gizli');
    expect(fetchUserFriends).toHaveBeenLastCalledWith('target', 'next');
    await waitFor(() => expect(screen.queryByText('first')).not.toBeInTheDocument());
  });
});
