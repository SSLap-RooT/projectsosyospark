import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParticipationRightsPage, DirectPurchaseForm } from './direct-purchases';
import { WalletPage, WalletTopupPage } from './finance-pages';

const profileId = '12345678-1234-4234-8234-123456789012';
afterEach(() => vi.unstubAllGlobals());

describe('Participation rights UI', () => {
  it('shows integer business totals, exactly four packages and friendly movement labels', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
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
      expect(screen.getByRole('radio', { name: label })).toBeVisible();
    for (const label of ['Satın Alındı', 'İhaleye Ayrıldı', 'Serbest Bırakıldı', 'Kullanıldı'])
      expect(screen.getByText(new RegExp(label))).toBeVisible();
    expect(screen.queryByText(/TL bakiye|Bakiye yükle|1 Katılım Hakkı =/)).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: '10 Hak' }));
    expect(screen.getByText(/Ödeme toplamı:/)).toHaveTextContent(/1\.000,00\s*₺/);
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
  it('sends only the chosen product and transient buyer data, never a client price', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: 'Test payment rejected' }), { status: 400 }),
    );
    vi.stubGlobal('fetch', fetcher);
    render(
      <DirectPurchaseForm
        product={{
          purpose: 'participation_purchase',
          organizationProfilePublicId: profileId,
          quantity: 3,
        }}
        totalKurus="30000"
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('T.C. Kimlik Numarası'), '11111111111');
    await user.type(screen.getByLabelText('Cep telefonu'), '+905551112233');
    await user.type(screen.getByLabelText('Fatura adresi'), 'Test billing address');
    await user.click(screen.getByRole('button', { name: 'iyzico ile Satın Al' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    const init = (fetcher.mock.calls as unknown as [string, RequestInit][])[0]![1];
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      purpose: 'participation_purchase',
      organizationProfilePublicId: profileId,
      quantity: 3,
    });
    expect(body).not.toHaveProperty('amountKurus');
    expect(body).not.toHaveProperty('userId');
    expect(screen.getByRole('alert')).toHaveTextContent('Test payment rejected');
  });
});
