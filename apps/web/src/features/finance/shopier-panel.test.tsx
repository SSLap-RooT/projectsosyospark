import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ShopierPanel } from './shopier-panel';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const offer = {
  sku: 'rights-3',
  title: '3 Katılım Hakkı',
  priceKurus: '30000',
  available: false,
  productId: null,
  creating: false,
  syncedAt: null,
};
it('requires confirmation and preserves exact kuruş when editing a package independently', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) =>
    Response.json({
      mode: 'automatic',
      connected: true,
      enabled: false,
      pending: 0,
      offers: [offer],
    }),
  );
  vi.stubGlobal('fetch', fetcher);
  render(<ShopierPanel />);
  const user = userEvent.setup();
  const field = await screen.findByLabelText('Paket fiyatı (TL)');
  await user.clear(field);
  await user.type(field, '247,09');
  const save = screen.getByRole('button', { name: 'Fiyatı kaydet' });
  await user.click(save);
  expect(confirm).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledOnce();
  await user.click(save);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(JSON.parse(String(fetcher.mock.calls[1]![1]?.body))).toEqual({
    action: 'price',
    mode: 'automatic',
    sku: 'rights-3',
    priceKurus: '24709',
  });
});
it('keeps the token out of rendered settings and clears the password input on submit', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        mode: 'manual',
        connected: false,
        enabled: false,
        pending: 0,
        offers: [offer],
      }),
    ),
  );
  render(<ShopierPanel />);
  const user = userEvent.setup();
  const password = await screen.findByLabelText('Kişisel erişim anahtarı');
  expect(password).toHaveAttribute('type', 'password');
  await user.type(password, 'fixture-test-only');
  await user.click(screen.getByRole('button', { name: 'Bağlantıyı doğrula ve kaydet' }));
  expect(password).toHaveValue('');
  expect(screen.queryByText('fixture-test-only')).toBeNull();
});
it('keeps manual approval explicit, previews only canonical links and hides automatic actions', async () => {
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) =>
    Response.json({ mode: 'manual', connected: true, enabled: false, pending: 0, offers: [offer] }),
  );
  vi.stubGlobal('fetch', fetcher);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  const user = userEvent.setup();
  render(<ShopierPanel />);
  expect(await screen.findByRole('button', { name: 'Satışları aç' })).toBeDisabled();
  expect(screen.queryByText(/Eksik ürünleri Shopier/)).toBeNull();
  expect(screen.queryByText('Shopier’de oluştur')).toBeNull();
  await user.click(screen.getByText('Manuel ürün bağla'));
  const input = screen.getByLabelText('Shopier ürün numarası veya bağlantısı');
  const submit = screen.getByRole('button', { name: 'Ürünü ve fiyatı onayla' });
  await user.click(input);
  await user.paste('https://shopier.com.example.org/333');
  expect(submit).toBeDisabled();
  expect(screen.queryByRole('link', { name: /numaralı ürünü aç/ })).toBeNull();
  await user.clear(input);
  await user.paste('https://www.shopier.com/store/333');
  expect(screen.getByRole('link', { name: /numaralı ürünü aç/ })).toHaveAttribute(
    'href',
    'https://www.shopier.com/333',
  );
  await user.click(screen.getByRole('checkbox'));
  expect(submit).toBeEnabled();
  await user.type(input, '4');
  expect(submit).toBeDisabled();
  await user.click(screen.getByRole('checkbox'));
  await user.click(submit);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(JSON.parse(String(fetcher.mock.calls[1]![1]?.body))).toEqual({
    action: 'manualLink',
    sku: 'rights-3',
    productId: '3334',
    previousProductId: null,
    priceKurus: '30000',
    confirmed: true,
  });
});
it('preserves the manual connection when automatic mode is declined by the provider', async () => {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST'
      ? Response.json({ code: 'SHOPIER_PRODUCTS_ACCESS' }, { status: 403 })
      : Response.json({
          mode: 'manual',
          connected: true,
          enabled: true,
          pending: 0,
          offers: [{ ...offer, productId: '444', syncedAt: '2026-01-01T00:00:00Z' }],
        }),
  );
  vi.stubGlobal('fetch', fetcher);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<ShopierPanel />);
  await userEvent.click(await screen.findByRole('button', { name: 'Otomatik moda geç' }));
  expect(await screen.findByText(/Shopier ürünleri okumaya izin vermedi/)).toBeVisible();
  expect(screen.getByText('Web satışları açık')).toBeVisible();
  expect(JSON.parse(String(fetcher.mock.calls[1]![1]?.body))).toEqual({
    action: 'mode',
    mode: 'automatic',
  });
});
