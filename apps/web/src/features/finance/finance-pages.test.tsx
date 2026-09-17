import { render, screen, waitFor, within } from '@testing-library/react';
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
    const header = screen.getByRole('heading', { name: 'Bakiye yükle' }).closest('header');
    const payButton = screen.getByRole('button', { name: 'iyzico ile Öde' });
    const form = payButton.closest('form');
    if (!header || !form) throw new Error('Expected the top-up header and payment form');
    expect(within(header).getByRole('img', { name: 'Visa' })).toBeVisible();
    expect(within(header).getByRole('img', { name: 'MasterCard' })).toBeVisible();
    const iyzico = within(form).getByRole('img', { name: 'iyzico ile Öde' });
    expect(iyzico).toBeVisible();
    expect(
      payButton.compareDocumentPosition(iyzico) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const checkoutNav = within(form).getByRole('navigation', {
      name: 'Ödeme öncesi yasal bilgiler',
    });
    expect(checkoutNav).toBeVisible();
    expect(checkoutNav.closest('details')).toBeNull();
    expect(
      checkoutNav.compareDocumentPosition(payButton) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const legalNav = screen.getByRole('navigation', { name: 'Yasal Bilgiler' });
    expect(legalNav).toBeVisible();
    expect(within(legalNav).getAllByRole('link')).toHaveLength(4);
    expect(within(checkoutNav).getAllByRole('link')).toHaveLength(3);
    expect(within(legalNav).getByRole('link', { name: 'Hakkımızda' })).toHaveAttribute(
      'href',
      '/hakkimizda',
    );
    for (const [label, href] of [
      ['Teslimat ve İade Şartları', '/teslimat-ve-iade'],
      ['Gizlilik', '/gizlilik'],
      ['Mesafeli Satış Sözleşmesi', '/mesafeli-satis-sozlesmesi'],
    ]) {
      const checkoutLink = within(checkoutNav).getByRole('link', { name: `${label} (yeni sekme)` });
      expect(checkoutLink).toBeVisible();
      expect(checkoutLink).toHaveAttribute('href', href);
      const accountLink = within(legalNav).getByRole('link', { name: label });
      expect(accountLink).toBeVisible();
      expect(accountLink).toHaveAttribute('href', href);
    }
  });

  it('updates the legal preview from the current form without persisting buyer data', async () => {
    const user = userEvent.setup();
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const initialUrl = window.location.href;
    render(<WalletTopupPage />);
    await user.click(screen.getByText('İşlem bilgileri ve sözleşme önizlemesi (taslak)'));
    await user.type(screen.getByLabelText('Yüklenecek Tutar'), '12,34');
    await user.type(screen.getByLabelText('Fatura / Kayıt Adresi'), 'Test fatura adresi');

    expect(screen.getByText('12,34 ₺')).toBeVisible();
    expect(screen.getByText(/tek başına bir dijital hizmet satın alımı değildir/)).toBeVisible();
    expect(screen.getByText('Test fatura adresi', { selector: 'dd' })).toBeVisible();
    expect(window.location.href).toBe(initialUrl);
    expect(storage).not.toHaveBeenCalled();
    expect(createPaymentIntent).not.toHaveBeenCalled();
    storage.mockRestore();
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
