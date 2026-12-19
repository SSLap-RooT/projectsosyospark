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
    Response.json({ connected: true, enabled: false, pending: 0, offers: [offer] }),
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
    sku: 'rights-3',
    priceKurus: '24709',
  });
});
it('keeps the token out of rendered settings and clears the password input on submit', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({ connected: false, enabled: false, pending: 0, offers: [offer] }),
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
