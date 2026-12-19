import { describe, expect, it } from 'vitest';
import { paidOrder, productSchema } from './shopier-client.js';

const item = { productId: '123', quantity: 1, price: '199.09', type: 'digital' };
const order = {
  id: '12',
  paymentStatus: 'paid',
  currency: 'TRY',
  dateCreated: '2026-12-18T13:10:01+0300',
  note: 'SS-' + 'A'.repeat(24),
  lineItems: [item],
  totals: { total: '199.09', subtotal: '199.09', shipping: '0', discount: '0.00' },
};
describe('Shopier API responses', () => {
  it('handles the exact decimal amount and normalizes only the matching note', () => {
    expect(paidOrder.parse({ ...order, note: ' ' + order.note.toLowerCase() + ' ' })).toMatchObject(
      { note: order.note, totals: { total: '19909' } },
    );
  });
  it.each([
    { lineItems: [] },
    { lineItems: [item, item] },
    { lineItems: [{ ...item, quantity: 2 }] },
    { lineItems: [{ ...item, price: '199.90' }] },
    { paymentStatus: 'unpaid' },
    { currency: 'EUR' },
    { refunds: [{ status: 'pending' }] },
    { note: order.note + ' extra' },
    { totals: { ...order.totals, discount: '1.00' } },
    { totals: { ...order.totals, total: '199.091' } },
  ])('rejects nonmatching orders %#', (patch) => {
    expect(paidOrder.safeParse({ ...order, ...patch }).success).toBe(false);
  });
  it.each([
    'http://shopier.com/1',
    'https://shopier.com.example.org/1',
    'invalid',
    'https://user@www.shopier.com/1',
  ])('rejects unsafe payment URLs %#', (url) => {
    expect(
      productSchema.safeParse({
        id: '1',
        type: 'digital',
        priceData: { currency: 'TRY', price: '1' },
        url,
        stockStatus: 'inStock',
      }).success,
    ).toBe(false);
  });
});
