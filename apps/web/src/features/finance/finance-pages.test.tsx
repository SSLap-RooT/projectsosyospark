import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as FinanceApiModule from './finance-api';
import { WalletTopupPage } from './finance-pages';
import {
  createPaymentIntent,
  fetchWallet,
  fetchWalletPaymentResult,
  FinanceApiError,
} from './finance-api';

vi.mock('./finance-api', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceApiModule>();
  return {
    ...actual,
    createPaymentIntent: vi.fn(),
    fetchWallet: vi.fn(),
    fetchWalletPaymentResult: vi.fn(),
  };
});

describe('WalletTopupPage', () => {
  beforeEach(() => {
    vi.mocked(createPaymentIntent).mockReset();
    vi.mocked(fetchWallet).mockReset();
    vi.mocked(fetchWalletPaymentResult).mockReset();
    window.history.replaceState({}, '', '/cuzdan/bakiye-yukle');
  });

  it('renders one iyzico checkout action with transient buyer fields and no bank transfer choice', () => {
    render(<WalletTopupPage />);

    expect(screen.getByLabelText('Yüklenecek Tutar')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByLabelText('Kimlik Numarası')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByLabelText('Cep Telefonu')).toHaveAttribute('inputmode', 'tel');
    expect(screen.getByLabelText('Fatura / Kayıt Adresi')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByRole('button', { name: 'iyzico ile Öde' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText('Banka transferi')).not.toBeInTheDocument();
    expect(screen.queryByText('PayTR')).not.toBeInTheDocument();
    expect(screen.queryByText('Shopier')).not.toBeInTheDocument();
  });

  it('normalizes buyer data, sends integer kurus, and shows controlled provider unavailability', async () => {
    vi.mocked(createPaymentIntent).mockRejectedValue(
      new FinanceApiError('IYZICO_CONFIG_MISSING', 'server detail', 503),
    );
    const user = userEvent.setup();
    render(<WalletTopupPage />);

    await user.type(screen.getByLabelText('Yüklenecek Tutar'), '750,00');
    await user.type(screen.getByLabelText('Kimlik Numarası'), '11111111110');
    await user.type(screen.getByLabelText('Cep Telefonu'), '0555 111 22 33');
    await user.type(screen.getByLabelText('Fatura / Kayıt Adresi'), 'Muratpaşa Antalya');
    await user.click(screen.getByRole('button', { name: 'iyzico ile Öde' }));

    expect(createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'iyzico',
        purpose: 'wallet_topup',
        amountKurus: '75000',
        iyzicoBuyer: {
          identityNumber: '11111111110',
          gsmNumber: '+905551112233',
          registrationAddress: 'Muratpaşa Antalya',
        },
      }),
    );
    expect(screen.getByText('Ödeme sistemi şu anda kullanılamıyor.')).toBeInTheDocument();
  });

  it('uses the authenticated backend result before showing callback success and refreshed balance', async () => {
    const publicId = '4db33e73-dcd1-42ef-b08e-2fb31fe923b8';
    window.history.replaceState({}, '', `/cuzdan/bakiye-yukle?paymentIntent=${publicId}`);
    vi.mocked(fetchWalletPaymentResult).mockResolvedValue({
      publicId,
      amountKurus: '75000',
      currency: 'TRY',
      status: 'succeeded',
    });
    vi.mocked(fetchWallet).mockResolvedValue({
      currency: 'TRY',
      availableBalanceKurus: '125000',
    });

    render(<WalletTopupPage />);

    await waitFor(() => {
      expect(screen.getByText(/Ödemen başarıyla tamamlandı\./)).toBeInTheDocument();
    });
    expect(fetchWalletPaymentResult).toHaveBeenCalledWith(publicId);
    expect(fetchWallet).toHaveBeenCalled();
    expect(screen.getByText(/1\.250,00/)).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });
});
