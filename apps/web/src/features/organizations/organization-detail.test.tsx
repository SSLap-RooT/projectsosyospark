import { publicOrganizationProfileSchema } from '@sosyospark/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchClientSession } from '../auth/client-session';
import * as api from './organizations-api';
import { OrganizationDetailPage } from './organizations-pages';

vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));
vi.mock('./organizations-api', async (original) => ({
  ...(await original<typeof api>()),
  fetchOrganization: vi.fn(),
  fetchOrganizationPosts: vi.fn(),
  fetchOrganizationMenu: vi.fn(),
  fetchOrganizationGallery: vi.fn(),
  fetchOrganizationAnnouncements: vi.fn(),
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

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState({}, '', '/');
  vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });
  vi.mocked(api.fetchOrganization).mockResolvedValue(profile);
  vi.mocked(api.fetchOrganizationPosts).mockResolvedValue([]);
  vi.mocked(api.fetchOrganizationMenu).mockResolvedValue([]);
  vi.mocked(api.fetchOrganizationGallery).mockResolvedValue([]);
  vi.mocked(api.fetchOrganizationAnnouncements).mockResolvedValue([]);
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
