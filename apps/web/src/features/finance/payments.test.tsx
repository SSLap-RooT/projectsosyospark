import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminPaymentsPage } from './payments';
afterEach(() => {
  vi.unstubAllGlobals();
});
const record = {
  ref: '12345678-1234-4234-8234-123456789012',
  orderId: '9857',
  provider: 'shopier',
  amountKurus: '9900',
  currency: 'TRY',
  purpose: 'premium_purchase',
  quantity: null,
  durationDays: '30',
  username: 'deneme',
  organization: null,
  recordedAt: '2026-12-19T11:12:13.000Z',
  test: false,
  refundedAt: null,
};
const detail = {
  record: {
    ...record,
    createdAt: record.recordedAt,
    productId: '34',
    name: 'Hedef Üye',
    email: 'hedef@example.org',
    organizationId: null,
    acceptedAt: record.recordedAt,
    version: '2026-12-19',
  },
  order: {
    id: '9857',
    paymentStatus: 'paid',
    currency: 'TRY',
    dateCreated: record.recordedAt,
    note: 'SS-' + 'A'.repeat(24),
    totals: { total: '99', subtotal: '99' },
    shippingInfo: {
      firstName: 'Örnek',
      lastName: 'Alıcı',
      phone: '555',
      email: 'alici@example.org',
    },
    lineItems: [{ productId: '34', title: 'Premium', price: '99', quantity: 1 }],
    refundPendingOrPaid: false,
    hasReturns: false,
  },
  outcome: 'verified',
  checkedAt: record.recordedAt,
};
it('keeps contacts out of the list, filters via POST and opens the beneficiary and buyer only on demand', async () => {
  const requests: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      requests.push(JSON.parse(String(init.body)));
      expect(init.method).toBe('POST');
      expect(init.cache).toBe('no-store');
      return Response.json(url.endsWith('/payments') ? { items: [record], more: false } : detail);
    }),
  );
  const user = userEvent.setup();
  render(<AdminPaymentsPage />);
  expect(await screen.findByText('@deneme')).toBeVisible();
  expect(screen.queryByText('alici@example.org')).toBeNull();
  await user.type(screen.getByRole('searchbox'), '9857');
  await user.selectOptions(screen.getByRole('combobox'), 'shopier');
  await user.click(screen.getByRole('button', { name: 'Ara' }));
  await waitFor(() =>
    expect(requests).toContainEqual({ provider: 'shopier', search: '9857', page: 1 }),
  );
  await user.click(await screen.findByRole('button', { name: /@deneme/ }));
  expect(await screen.findByText('alici@example.org')).toBeVisible();
  expect(screen.getByText('Hedef Üye')).toBeVisible();
  expect(screen.getByText(detail.order.note)).toBeVisible();
  expect(requests).toContainEqual({ action: 'view', ref: record.ref });
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByText('alici@example.org')).toBeNull());
});
it('keeps the test path distinct and never prints remote errors', async () => {
  const requests: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      requests.push(JSON.parse(String(init.body)));
      return url.endsWith('/payments')
        ? Response.json({ items: [], more: false })
        : Response.json({ code: 'SHOPIER_TEST_ORDER', message: 'hidden' }, { status: 409 });
    }),
  );
  const user = userEvent.setup();
  render(<AdminPaymentsPage />);
  await user.click(screen.getByText('1 TL test siparişi'));
  await user.type(screen.getByLabelText('Shopier sipariş numarası'), '123');
  await user.type(screen.getByLabelText('Test ürün numarası'), '456');
  await user.click(screen.getByText('Test siparişini kontrol et'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Test siparişi doğrulanamadı');
  expect(screen.queryByText('hidden')).toBeNull();
  expect(requests).toContainEqual({ action: 'checkTestOrder', orderId: '123', productId: '456' });
});
