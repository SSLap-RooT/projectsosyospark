import { organizationManageSchema, type FeedResponse, type Post } from '@sosyospark/contracts';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchClientSession } from '../auth/client-session';
import * as api from '../organizations/organizations-api';
import { BusinessPostsPage } from './business-pages';

vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));
vi.mock('../organizations/organizations-api', async (original) => ({
  ...(await original<typeof api>()),
  fetchManage: vi.fn(),
  fetchManagedOrganizationPosts: vi.fn(),
  updateOrganizationPost: vi.fn(),
}));

const orgId = '00000000-0000-4000-8000-000000000001';
const otherOrgId = '00000000-0000-4000-8000-000000000002';
const organization = organizationManageSchema.parse({
  publicId: orgId,
  type: 'business',
  legalName: 'Ada Kahve',
  registrationNumber: null,
  status: 'active',
  rejectionReason: null,
  submittedAt: null,
  approvedAt: null,
  profiles: [],
});

function post(index: number): Post {
  return {
    publicId: `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    author: {
      userId: orgId,
      username: 'ada',
      displayName: 'Ada Kahve',
      avatarKey: null,
      avatarUrl: null,
    },
    scope: 'district',
    visibility: 'public',
    status: 'published',
    kind: 'standard',
    provinceId: orgId,
    districtId: otherOrgId,
    provinceSlug: 'istanbul',
    districtSlug: 'kadikoy',
    body: `Paylaşım ${index}`,
    publishedAt: '2026-10-01T12:00:00.000Z',
    editedAt: null,
    media: [],
    likeCount: 0,
    commentCount: 0,
    likedByViewer: false,
    viewerCanDelete: true,
    originalPost: null,
    poll: null,
    mentions: [],
    friendTags: [],
    businessTags: [],
    event: null,
    organization: null,
    showInFeed: true,
    boosted: false,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });
  vi.mocked(api.fetchManage).mockResolvedValue(organization);
});

describe('managed business post history', () => {
  it('loads beyond the first twenty posts and edits an older post without duplicating rows', async () => {
    const initial = Array.from({ length: 20 }, (_, index) => post(index + 1));
    const older = post(21);
    vi.mocked(api.fetchManagedOrganizationPosts)
      .mockResolvedValueOnce({ posts: initial, nextCursor: 'older-page' })
      .mockResolvedValueOnce({ posts: [initial[19]!, older], nextCursor: null });
    vi.mocked(api.updateOrganizationPost).mockResolvedValue({
      ...older,
      body: 'Eski gönderi güncellendi',
      editedAt: '2026-10-06T00:00:00.000Z',
    });
    const user = userEvent.setup();
    const view = render(<BusinessPostsPage locale="tr" publicId={orgId} />);
    await user.click(await screen.findByRole('button', { name: 'Eski gönderileri yükle' }));
    await screen.findByText('Paylaşım 21', { exact: true });
    expect(api.fetchManagedOrganizationPosts).toHaveBeenLastCalledWith(orgId, 'older-page');
    expect(view.container.querySelectorAll('.biz-post')).toHaveLength(21);
    expect(
      screen.queryByRole('button', { name: 'Eski gönderileri yükle' }),
    ).not.toBeInTheDocument();
    const olderRow = within(view.container.querySelectorAll<HTMLElement>('.biz-post')[20]!);
    await user.click(olderRow.getByRole('button', { name: 'Gönderi işlemleri' }));
    await user.click(screen.getByRole('menuitem', { name: 'Düzenle' }));
    await user.clear(screen.getByLabelText('Gönderi metni'));
    await user.type(screen.getByLabelText('Gönderi metni'), 'Eski gönderi güncellendi');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    expect(await screen.findByText('Eski gönderi güncellendi')).toBeInTheDocument();
    expect(api.updateOrganizationPost).toHaveBeenCalledWith(orgId, older.publicId, {
      body: 'Eski gönderi güncellendi',
    });
    expect(screen.getByText('Paylaşım 1', { exact: true })).toBeInTheDocument();
  });

  it('keeps loaded posts on a pagination failure and retries the same cursor once at a time', async () => {
    let finish!: (page: FeedResponse) => void;
    vi.mocked(api.fetchManagedOrganizationPosts)
      .mockResolvedValueOnce({ posts: [post(1)], nextCursor: 'retry-page' })
      .mockRejectedValueOnce(new Error('offline'))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
    const user = userEvent.setup();
    render(<BusinessPostsPage locale="tr" publicId={orgId} />);
    await user.click(await screen.findByRole('button', { name: 'Eski gönderileri yükle' }));
    expect(
      await screen.findByText('Eski gönderiler yüklenemedi. Tekrar deneyin.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Paylaşım 1', { exact: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Eski gönderileri yükle' }));
    const pending = screen.getByRole('button', { name: 'Yükleniyor…' });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(api.fetchManagedOrganizationPosts).toHaveBeenCalledTimes(3);
    expect(api.fetchManagedOrganizationPosts).toHaveBeenNthCalledWith(3, orgId, 'retry-page');
    await act(async () => finish({ posts: [post(2)], nextCursor: null }));
    expect(await screen.findByText('Paylaşım 2', { exact: true })).toBeInTheDocument();
    expect(
      screen.queryByText('Eski gönderiler yüklenemedi. Tekrar deneyin.'),
    ).not.toBeInTheDocument();
  });

  it('ignores an older-page response after switching organizations', async () => {
    let finish!: (page: FeedResponse) => void;
    vi.mocked(api.fetchManagedOrganizationPosts)
      .mockResolvedValueOnce({ posts: [post(1)], nextCursor: 'previous-business' })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValueOnce({ posts: [post(30)], nextCursor: null });
    const user = userEvent.setup();
    const view = render(<BusinessPostsPage locale="tr" publicId={orgId} />);
    await user.click(await screen.findByRole('button', { name: 'Eski gönderileri yükle' }));
    view.rerender(<BusinessPostsPage locale="tr" publicId={otherOrgId} />);
    await screen.findByText('Paylaşım 30', { exact: true });
    await act(async () => finish({ posts: [post(2)], nextCursor: 'stale-page' }));
    expect(screen.queryByText('Paylaşım 1', { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText('Paylaşım 2', { exact: true })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Eski gönderileri yükle' }),
    ).not.toBeInTheDocument();
  });

  it('offers a retry when the first page fails without showing a false empty state', async () => {
    vi.mocked(api.fetchManagedOrganizationPosts)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ posts: [post(1)], nextCursor: null });
    const user = userEvent.setup();
    render(<BusinessPostsPage locale="tr" publicId={orgId} />);
    await user.click(await screen.findByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() =>
      expect(screen.getByText('Paylaşım 1', { exact: true })).toBeInTheDocument(),
    );
    expect(screen.queryByText('Henüz gönderi yok.')).not.toBeInTheDocument();
    expect(screen.queryByText('Gönderiler yüklenemedi.')).not.toBeInTheDocument();
  });
});
