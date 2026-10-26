import { promoCampaignSchema } from '@sosyospark/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampaignDetailPage, CampaignsPage } from './campaigns-pages';

vi.mock('../auth/client-session', () => ({
  fetchClientSession: async () => ({ authenticated: false }),
}));
const network = vi.fn<typeof fetch>();
const response = (data: unknown) =>
  new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
const past = promoCampaignSchema.parse({
  publicId: '00000000-0000-4000-8000-000000000001',
  organizationPublicId: '00000000-0000-4000-8000-000000000010',
  organizationProfilePublicId: '00000000-0000-4000-8000-000000000011',
  organizationSlug: 'ada-kahve',
  organizationName: 'Ada Kahve',
  organizationLogoUrl: null,
  title: 'Geçmiş kahve kampanyası',
  description: 'Üyelere özel kahve fırsatı.',
  benefitText: 'Bir kahve ücretsiz',
  termsText: 'Üye başına bir kez.',
  category: 'beverage',
  imageUrl: null,
  province: { id: '00000000-0000-4000-8000-000000000020', name: 'Antalya', slug: 'antalya' },
  district: null,
  startsAt: '2026-01-01T00:00:00Z',
  endsAt: '2026-01-02T00:00:00Z',
  status: 'expired',
  viewerJoined: false,
  createdAt: '2026-01-01T00:00:00Z',
});
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
  window.history.replaceState({}, '', '/kampanyalar');
});
afterEach(() => vi.unstubAllGlobals());

describe('campaign history', () => {
  it('loads and paginates the past tab without offering a new campaign code', async () => {
    network.mockResolvedValueOnce(response({ campaigns: [], nextCursor: null }));
    render(<CampaignsPage locale="tr" />);
    const user = userEvent.setup();
    await screen.findByText('Konumuna uygun aktif kampanya yok.');
    network.mockResolvedValueOnce(response({ campaigns: [past], nextCursor: past.publicId }));
    await user.click(screen.getByRole('button', { name: 'Geçmiş' }));
    await screen.findByRole('heading', { name: past.title });
    expect(
      new URL(String(network.mock.calls.at(-1)![0]), window.location.origin).searchParams.get(
        'period',
      ),
    ).toBe('past');
    expect(screen.queryByRole('link', { name: 'Kodu al' })).not.toBeInTheDocument();
    network.mockResolvedValueOnce(
      response({
        campaigns: [
          {
            ...past,
            publicId: '00000000-0000-4000-8000-000000000002',
            title: 'Daha eski kampanya',
          },
        ],
        nextCursor: null,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    await screen.findByRole('heading', { name: 'Daha eski kampanya' });
    expect(screen.getByRole('heading', { name: past.title })).toBeInTheDocument();
    expect(
      new URL(String(network.mock.calls.at(-1)![0]), window.location.origin).searchParams.get(
        'cursor',
      ),
    ).toBe(past.publicId);
  });

  it('shows expired details as read-only and returns to the past list', async () => {
    network.mockImplementation(async (path) =>
      String(path).endsWith('/mine')
        ? response({ participations: [] })
        : response({ campaign: past }),
    );
    render(<CampaignDetailPage locale="tr" publicId={past.publicId} />);
    await screen.findByRole('heading', { name: past.title });
    expect(
      screen.getByText('Bu kampanya sona erdi. Yeni katılım ve kod alımı kapalıdır.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kodu al' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kampanyalar' })).toHaveAttribute(
      'href',
      '/kampanyalar?period=past',
    );
    expect(network.mock.calls.every(([, init]) => !init?.method || init.method === 'GET')).toBe(
      true,
    );
  });
});
