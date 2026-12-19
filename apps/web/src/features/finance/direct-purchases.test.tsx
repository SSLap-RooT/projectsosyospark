import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShopierCheckoutForm } from './shopier-checkout';
import { ParticipationRightsPage } from './direct-purchases';
import { WalletPage, WalletTopupPage } from './finance-pages';

const profileId = '12345678-1234-4234-8234-123456789012';
afterEach(() => vi.unstubAllGlobals());

describe('Participation rights UI', () => {
  it('shows integer business totals, exactly four packages and friendly movement labels', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/catalog')
          ? Response.json(
              [1, 3, 5, 10].map((q) => ({
                sku: 'rights-' + q,
                title: 'Hak',
                available: true,
                priceKurus: q === 10 ? '94555' : String(q * 10000),
              })),
            )
          : new Response(
              JSON.stringify({
                account: {
                  organizationProfilePublicId: profileId,
                  availableCredits: 5,
                  reservedCredits: 3,
                },
                movements: ['PURCHASE', 'RESERVE', 'RELEASE', 'CONSUME'].map((type, i) => ({
                  publicId: `12345678-1234-4234-8234-12345678901${i}`,
                  type,
                  quantity: 1,
                  reason: 'test',
                  auctionPublicId: null,
                  paymentPublicId: profileId,
                  reference: type,
                  createdAt: '2026-01-01T00:00:00.000Z',
                })),
              }),
              { status: 200 },
            ),
      ),
    );
    render(<ParticipationRightsPage publicId={profileId} />);
    expect(await screen.findByRole('heading', { name: 'Katılım Haklarım' })).toBeVisible();
    expect(screen.getByText('Kullanılabilir: 5')).toBeVisible();
    expect(screen.getByText('Blokede: 3')).toBeVisible();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    for (const label of ['1 Hak', '3 Hak', '5 Hak', '10 Hak'])
      expect(screen.getByRole('radio', { name: new RegExp('^' + label) })).toBeVisible();
    for (const label of ['Satın Alındı', 'İhaleye Ayrıldı', 'Serbest Bırakıldı', 'Kullanıldı'])
      expect(screen.getByText(new RegExp(label))).toBeVisible();
    expect(screen.queryByText(/TL bakiye|Bakiye yükle|1 Katılım Hakkı =/)).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /^10 Hak/ }));
    expect(screen.getByText(/Ödeme toplamı/)).toHaveTextContent(/945,55\s*₺/);
  });
  it('does not display rights or checkout to unauthorized callers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 })),
    );
    render(<ParticipationRightsPage publicId={profileId} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('yalnız ilgili işletmenin yetkili');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });
  it('retired personal wallet views cannot create a purchase', () => {
    render(
      <>
        <WalletPage />
        <WalletTopupPage />
      </>,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
  it('uses a single-use Shopier note and checks the account result without collecting a national ID', async () => {
    const ticket = {
      publicId: profileId,
      code: 'SS-' + 'A'.repeat(24),
      url: 'https://www.shopier.com/314',
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    };
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) =>
      Response.json(init?.method === 'POST' ? ticket : { status: 'pending' }),
    );
    vi.stubGlobal('fetch', fetcher);
    render(
      <ShopierCheckoutForm
        sku="rights-3"
        organizationProfilePublicId={profileId}
        offer={{ sku: 'rights-3', priceKurus: '30000', title: '3 Katılım Hakkı', available: true }}
      />,
    );
    expect(screen.queryByLabelText('T.C. Kimlik Numarası')).toBeNull();
    const submit = screen.getByRole('button', { name: 'Ödeme kodu oluştur' });
    expect(submit).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: /Mesafeli Satış/ }));
    expect(submit).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: /Teslimat ve İade/ }));
    await userEvent.click(submit);
    expect(await screen.findByText(/“Sipariş notu”/)).toBeVisible();
    expect(await screen.findByText(ticket.code)).toBeVisible();
    expect(screen.getByRole('link', { name: /Shopier’de öde/ })).toHaveAttribute(
      'href',
      ticket.url,
    );
    expect(JSON.parse(String(fetcher.mock.calls[0]![1]?.body))).toEqual({
      sku: 'rights-3',
      expectedPriceKurus: '30000',
      agreements: { distanceSale: true, delivery: true, version: '2026-12-19' },
      organizationProfilePublicId: profileId,
    });
    await waitFor(() =>
      expect(fetcher).toHaveBeenCalledWith('/api/v1/purchases/' + profileId, { cache: 'no-store' }),
    );
  });
});
