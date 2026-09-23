import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { GroupDetailPage, GroupsListPage, MyGroupsPage } from './groups-pages';
import {
  fetchGroup,
  fetchGroupMembers,
  fetchGroupPosts,
  fetchMyGroups,
  fetchGroups,
  fetchGroupCategories,
} from './groups-api';

vi.mock('./groups-api', () => ({
  fetchMyGroups: vi.fn(),
  fetchGroups: vi.fn(),
  fetchGroupCategories: vi.fn(),
  fetchGroup: vi.fn(),
  fetchGroupPosts: vi.fn(),
  fetchGroupMembers: vi.fn(),
  fetchGroupManagedEvents: vi.fn(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../auth/client-session', () => ({
  fetchClientSession: vi.fn().mockResolvedValue({ authenticated: false }),
}));

vi.mock('../saved/bookmark-button', () => ({
  BookmarkButton: () => null,
}));

const messages = getMessages('tr');

describe('GroupsListPage categories', () => {
  it('offers every category in a labeled list and can filter then reset', async () => {
    const categories = Array.from({ length: 40 }, (_, i) => ({
      slug: `category-${i}`,
      nameKey: `Kategori ${i}`,
    }));
    vi.mocked(fetchGroupCategories).mockResolvedValue(categories);
    vi.mocked(fetchGroups).mockResolvedValue({ groups: [], nextCursor: null });
    render(<GroupsListPage locale="tr" messages={messages} />);
    await screen.findByRole('option', { name: 'Kategori 39' });
    const select = screen.getByRole('combobox', { name: messages.groups.category });
    expect(screen.getAllByRole('option')).toHaveLength(41);
    fireEvent.change(select, { target: { value: 'category-39' } });
    await waitFor(() =>
      expect(fetchGroups).toHaveBeenLastCalledWith({ category: 'category-39', limit: 20 }),
    );
    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => expect(fetchGroups).toHaveBeenLastCalledWith({ limit: 20 }));
  });
});

describe('MyGroupsPage', () => {
  it('shows an empty state when the member has no groups', async () => {
    vi.mocked(fetchMyGroups).mockResolvedValue({ groups: [], nextCursor: null });
    render(<MyGroupsPage locale="tr" messages={messages} />);
    expect(await screen.findByText(messages.groups.emptyMine)).toBeInTheDocument();
    expect(screen.queryByText(messages.groups.loadError)).toBeNull();
    expect(screen.queryByText(messages.shell.errorTitle)).toBeNull();
  });

  it('shows a dedicated error state when the API fails', async () => {
    vi.mocked(fetchMyGroups).mockRejectedValue(new Error('boom'));
    render(<MyGroupsPage locale="tr" messages={messages} />);
    expect(await screen.findByText(messages.groups.loadError)).toBeInTheDocument();
    expect(screen.queryByText(messages.groups.emptyMine)).toBeNull();
    await waitFor(() => expect(screen.queryByText(messages.shell.errorTitle)).toBeNull());
  });
});

describe('GroupDetailPage members', () => {
  it('links the member avatar and name to the canonical public profile route', async () => {
    const group: Awaited<ReturnType<typeof fetchGroup>> = {
      publicId: '00000000-0000-4000-8000-000000000001',
      slug: 'sosyospark-grubu',
      name: 'SosyoSpark Grubu',
      description: 'Grup açıklaması',
      category: { slug: 'local-life', nameKey: 'Yerel yaşam' },
      scope: 'district',
      status: 'active',
      provinceId: '00000000-0000-4000-8000-000000000002',
      districtId: '00000000-0000-4000-8000-000000000003',
      memberCount: 1,
      postCount: 0,
      avatarUrl: null,
      coverUrl: null,
      rejectionReason: null,
      submittedAt: '2026-09-09T00:00:00.000Z',
      approvedAt: '2026-09-09T00:00:00.000Z',
      createdAt: '2026-09-09T00:00:00.000Z',
      viewerMembership: null,
      viewerCanEdit: false,
      viewerCanManage: false,
      viewerCanManageMembers: false,
      viewerCanModeratePosts: false,
      viewerCanSubmit: false,
      friendsInGroupCount: 0,
      spokespersons: [],
    };
    vi.mocked(fetchGroup).mockResolvedValue(group);
    vi.mocked(fetchGroupPosts).mockResolvedValue({ posts: [], nextCursor: null });
    vi.mocked(fetchGroupMembers).mockResolvedValue([
      {
        username: 'ada',
        displayName: 'Ada Lovelace',
        avatarKey: null,
        avatarUrl: null,
        role: 'owner',
        status: 'active',
        joinedAt: '2026-09-09T00:00:00.000Z',
      },
    ]);

    render(<GroupDetailPage locale="tr" messages={messages} slug={group.slug} />);
    fireEvent.click(await screen.findByRole('button', { name: messages.groups.tabMembers }));

    const profileLinks = await screen.findAllByRole('link', { name: 'Ada Lovelace' });
    expect(profileLinks).toHaveLength(2);
    for (const link of profileLinks) {
      expect(link).toHaveAttribute('href', '/kullanici/ada');
    }
  });
});
