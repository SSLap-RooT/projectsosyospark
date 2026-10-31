import {
  organizationManageSchema,
  publicOrganizationProfileSchema,
  type Post,
} from '@sosyospark/contracts';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchClientSession } from '../auth/client-session';
import * as api from './organizations-api';
import { OrganizationDetailPage } from './organizations-pages';
import type * as CampaignsApi from '../campaigns/campaigns-api';
import type * as ReviewsApi from '../reviews/reviews-api';
import { fetchCampaigns } from '../campaigns/campaigns-api';
import { fetchBusinessReviews } from '../reviews/reviews-api';

vi.mock('../feed/post-card', () => ({
  PostCard: ({ post }: { post: Post }) => <article>{post.body}</article>,
}));
vi.mock('../campaigns/campaigns-api', async (original) => ({
  ...(await original<typeof CampaignsApi>()),
  fetchCampaigns: vi.fn(),
}));
vi.mock('../reviews/reviews-api', async (original) => ({
  ...(await original<typeof ReviewsApi>()),
  fetchBusinessReviews: vi.fn(),
}));

vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));
vi.mock('./organizations-api', async (original) => ({
  ...(await original<typeof api>()),
  fetchOrganization: vi.fn(),
  fetchOrganizationPosts: vi.fn(),
  fetchOrganizationMenu: vi.fn(),
  fetchOrganizationGallery: vi.fn(),
  fetchOrganizationAnnouncements: vi.fn(),
  fetchManagedGallery: vi.fn(),
  uploadOrganizationGalleryImage: vi.fn(),
  uploadOrganizationCover: vi.fn(),
}));

const profile = publicOrganizationProfileSchema.parse({
  publicId: '00000000-0000-4000-8000-000000000001',
  organizationPublicId: '00000000-0000-4000-8000-000000000002',
  type: 'institution',
  slug: 'kultur-merkezi',
  displayName: 'Kültür Merkezi',
  status: 'active',
  description: null,
  addressText: null,
  publicPhone: null,
  publicEmail: null,
  websiteUrl: null,
  logoUrl: null,
  verified: true,
  followerCount: 12,
  followedByViewer: false,
  viewerCanManage: false,
  province: { id: '00000000-0000-4000-8000-000000000003', slug: 'antalya', name: 'Antalya' },
  district: { id: '00000000-0000-4000-8000-000000000004', slug: 'muratpasa', name: 'Muratpaşa' },
});

const business = {
  ...profile,
  type: 'business' as const,
  displayName: 'Ada Kahve',
  slug: 'ada-kahve',
};
function managed(coverUrl: string | null = null) {
  return organizationManageSchema.parse({
    publicId: business.organizationPublicId,
    type: 'business',
    legalName: 'Ada Kahve',
    registrationNumber: null,
    status: 'active',
    rejectionReason: null,
    submittedAt: null,
    approvedAt: null,
    profiles: [
      {
        ...business,
        coverUrl,
        rejectionReason: null,
        submittedAt: null,
        approvedAt: null,
        viewerRole: 'owner',
      },
    ],
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState({}, '', '/');
  vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });
  vi.mocked(api.fetchOrganization).mockResolvedValue(profile);
  vi.mocked(api.fetchOrganizationPosts).mockResolvedValue({ posts: [], nextCursor: null });
  vi.mocked(api.fetchOrganizationMenu).mockResolvedValue([]);
  vi.mocked(api.fetchOrganizationGallery).mockResolvedValue([]);
  vi.mocked(api.fetchOrganizationAnnouncements).mockResolvedValue([]);
  vi.mocked(api.fetchManagedGallery).mockResolvedValue([]);
  vi.mocked(fetchCampaigns).mockResolvedValue({ campaigns: [], nextCursor: null });
  vi.mocked(fetchBusinessReviews).mockResolvedValue({
    reviews: [],
    summary: { count: 0, average: 0 },
    nextCursor: null,
    eligibleEvents: [],
  });
});

describe('organization profile loading', () => {
  it('shows a retry for an unavailable tab without presenting it as empty or losing the profile', async () => {
    vi.mocked(api.fetchOrganizationPosts).mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    render(<OrganizationDetailPage locale="tr" slug={profile.slug} />);
    expect(await screen.findByRole('heading', { name: profile.displayName })).toBeInTheDocument();
    expect(
      await screen.findByText('Bu bölüm yüklenemedi. Lütfen yeniden deneyin.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Henüz paylaşım yok.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /tekrar|yeniden/i }));
    expect(await screen.findByText('Henüz paylaşım yok.')).toBeInTheDocument();
    expect(api.fetchOrganizationPosts).toHaveBeenCalledTimes(2);
    expect(api.fetchOrganizationMenu).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Menü' }));
    expect(await screen.findByText('Henüz menü yayınlanmadı.')).toBeInTheDocument();
    expect(api.fetchOrganizationMenu).toHaveBeenCalledTimes(1);
  });

  it('keeps a profile transport failure recoverable instead of reporting not found', async () => {
    vi.mocked(api.fetchOrganization).mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    render(<OrganizationDetailPage locale="tr" slug={profile.slug} />);
    expect(await screen.findByText('Profil yüklenemedi.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /tekrar|yeniden/i }));
    expect(await screen.findByRole('heading', { name: profile.displayName })).toBeInTheDocument();
    expect(screen.getByText('Doğrulanmış kurum')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hakkında' }));
    expect(screen.getByRole('heading', { name: 'Kurum Bilgileri' })).toBeInTheDocument();
  });
});

describe('business profile owner actions and timeline', () => {
  it('loads more business posts while keeping an unavailable sidebar independent', async () => {
    vi.mocked(api.fetchOrganization).mockResolvedValue(business);
    vi.mocked(api.fetchOrganizationPosts)
      .mockResolvedValueOnce({
        posts: [{ publicId: 'first', body: 'First business post' } as Post],
        nextCursor: 'next',
      })
      .mockResolvedValueOnce({
        posts: [{ publicId: 'second', body: 'Second business post' } as Post],
        nextCursor: null,
      });
    vi.mocked(api.fetchOrganizationAnnouncements).mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    render(<OrganizationDetailPage locale="tr" slug={business.slug} />);
    expect(await screen.findByText('First business post')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Daha fazla yükle' }));
    expect(await screen.findByText('Second business post')).toBeInTheDocument();
    expect(screen.getByText('First business post')).toBeInTheDocument();
    expect(api.fetchOrganizationPosts).toHaveBeenLastCalledWith(business.slug, 'next');
    expect(fetchCampaigns).toHaveBeenCalledWith({
      limit: 20,
      organizationSlug: business.slug,
      period: 'active',
    });
    expect(fetchBusinessReviews).toHaveBeenCalledWith(business.slug, 3);
  });

  it('lets an authorized owner upload a cover on the public profile without losing the page', async () => {
    vi.mocked(api.fetchOrganization).mockResolvedValue({ ...business, viewerCanManage: true });
    let finish!: (value: ReturnType<typeof managed>) => void;
    vi.mocked(api.uploadOrganizationCover).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<OrganizationDetailPage locale="tr" slug={business.slug} />);
    const input = await screen.findByLabelText('Kapak görselini değiştir');
    const image = new File(['jpeg'], 'kapak.jpg', { type: 'image/jpeg' });
    await user.upload(input, image);
    expect(input).toBeDisabled();
    await act(async () => finish(managed('/new-cover.jpg')));
    expect(await screen.findByText('Kapak görseli güncellendi.')).toBeInTheDocument();
    expect(api.uploadOrganizationCover).toHaveBeenCalledWith(
      business.organizationPublicId,
      image,
      business.publicId,
    );
    expect(
      (document.querySelector('.biz-header__cover') as HTMLElement).style.backgroundImage,
    ).toContain('/new-cover.jpg?v=');
    expect(screen.getByRole('heading', { name: business.displayName })).toBeInTheDocument();
  });

  it('opens the real gallery uploader in the owner gallery tab and shows the uploaded photo', async () => {
    vi.mocked(api.fetchOrganization).mockResolvedValue({ ...business, viewerCanManage: true });
    vi.mocked(api.uploadOrganizationGalleryImage).mockResolvedValue([
      {
        publicId: '00000000-0000-4000-8000-000000000009',
        imageUrl: '/gallery-new.jpg',
        altText: 'Yeni galeri fotoğrafı',
        position: 0,
      },
    ]);
    const user = userEvent.setup();
    render(<OrganizationDetailPage locale="tr" slug={business.slug} />);
    await screen.findByRole('heading', { name: business.displayName });
    await user.click(screen.getByRole('button', { name: 'Galeri' }));
    // The owner editor is loaded as a separate chunk; wait for that bounded async boundary.
    const input = await screen.findByLabelText(/Fotoğraf ekle/, undefined, { timeout: 10000 });
    const image = new File(['jpeg'], 'galeri.jpg', { type: 'image/jpeg' });
    await user.upload(input, image);
    fireEvent.submit((input as HTMLInputElement).form!);
    expect(await screen.findByText('Fotoğraf yüklendi ve galerinize eklendi.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Yeni galeri fotoğrafı' })).toHaveAttribute(
      'src',
      '/gallery-new.jpg',
    );
    expect(api.uploadOrganizationGalleryImage).toHaveBeenCalledWith(
      business.organizationPublicId,
      image,
      business.publicId,
    );
  });

  it('does not show owner upload controls to a regular visitor', async () => {
    vi.mocked(api.fetchOrganization).mockResolvedValue(business);
    const user = userEvent.setup();
    render(<OrganizationDetailPage locale="tr" slug={business.slug} />);
    await screen.findByRole('heading', { name: business.displayName });
    expect(screen.queryByLabelText('Kapak görselini değiştir')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Galeri' }));
    await waitFor(() => expect(screen.getByText('Galeride henüz görsel yok.')).toBeInTheDocument());
    expect(screen.queryByLabelText(/Fotoğraf ekle/)).not.toBeInTheDocument();
    expect(api.fetchManagedGallery).not.toHaveBeenCalled();
  });
});
