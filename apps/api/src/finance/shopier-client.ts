import { HttpException } from '@nestjs/common';
import { z } from 'zod';
import { orderDetail, shopierTicket } from '@sosyospark/contracts';

export function shopierError(code: string, status = 409): never {
  throw new HttpException({ code: 'SHOPIER_' + code, message: 'SHOPIER_' + code }, status);
}
const id = z.string().regex(/^[1-9]\d{0,39}$/);
const money = z
  .string()
  .regex(/^\d{1,12}(?:\.\d{1,2})?$/)
  .transform((v) => {
    const [whole, cents = ''] = v.split('.');
    return (BigInt(whole!) * 100n + BigInt(cents.padEnd(2, '0'))).toString();
  });
export const productSchema = z.object({
  id,
  type: z.literal('digital'),
  url: shopierTicket.shape.url,
  priceData: z.object({
    currency: z.literal('TRY'),
    price: money,
    discount: z.literal(false).optional(),
  }),
  stockStatus: z.enum(['inStock', 'outOfStock']),
  options: z.array(z.unknown()).max(0).nullish(),
  variants: z.array(z.unknown()).max(0).nullish(),
});
const orderFields = z.object({
  id,
  paymentStatus: z.literal('paid'),
  currency: z.literal('TRY'),
  dateCreated: z.string().refine((s) => Number.isFinite(Date.parse(s))),
  note: z.string().trim().toUpperCase(),
  totals: z.object({
    total: money,
    subtotal: money,
    shipping: money.optional(),
    discount: money.optional(),
  }),
  lineItems: z
    .array(
      z.object({
        productId: id,
        type: z.literal('digital'),
        quantity: z.literal(1),
        price: money,
      }),
    )
    .length(1),
  refunds: z.array(z.object({ status: z.literal('failed') })).nullish(),
  returns: z.array(z.unknown()).max(0).nullish(),
});
const verifiedOrder = (note: z.ZodString) =>
  orderFields
    .extend({ note })
    .refine(
      (o) =>
        o.lineItems.length === 1 &&
        o.totals.total === o.lineItems[0]!.price &&
        o.totals.total === o.totals.subtotal &&
        (!o.totals.shipping || o.totals.shipping === '0') &&
        (!o.totals.discount || o.totals.discount === '0'),
    );
export const paidOrder = verifiedOrder(
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SS-[0-9A-F]{24}$/),
);
const testOrder = verifiedOrder(
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SS-TEST$/),
);
export type PaidOrder = z.infer<typeof paidOrder>;
function priceData(kurus: string) {
  const amount = BigInt(kurus);
  return {
    currency: 'TRY',
    price: `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`,
    discount: false,
  };
}

export class ShopierClient {
  constructor(private readonly token: string) {}
  private async request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
    const response = await fetch('https://api.shopier.com/v1/' + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + this.token,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(6500),
    }).catch(() => shopierError('UNREACHABLE', 502));
    if (response.status === 401) shopierError('AUTH', 403);
    if (response.status === 403) {
      if (path.startsWith('orders'))
        shopierError(path.startsWith('orders/') ? 'ORDER_DETAIL_ACCESS' : 'ORDERS_ACCESS', 403);
      shopierError(method === 'GET' ? 'PRODUCTS_ACCESS' : 'WRITE_ACCESS', 403);
    }
    if (response.status === 429) shopierError('RATE_LIMIT', 429);
    if (!response.ok) shopierError('REQUEST_FAILED', 502);
    return response.json().catch(() => shopierError('RESPONSE', 502));
  }
  async testOrders() {
    if (!Array.isArray(await this.request('orders?limit=1'))) shopierError('RESPONSE', 502);
  }
  async testProducts() {
    if (!Array.isArray(await this.request('products?limit=1'))) shopierError('RESPONSE', 502);
  }
  // Separate note and validation path. A test order never reaches fulfillment.
  async checkTestOrder(orderId: string, productId: string) {
    this.assertTest(await this.request('orders/' + id.parse(orderId)), orderId, productId);
  }
  private assertTest(raw: unknown, orderId: string, productId: string) {
    const parsed = testOrder.safeParse(raw);
    if (
      !parsed.success ||
      parsed.data.id !== orderId ||
      parsed.data.totals.total !== '100' ||
      parsed.data.lineItems[0]!.productId !== productId
    )
      shopierError('TEST_ORDER');
  }
  async get(productId: string) {
    const parsed = productSchema.safeParse(await this.request('products/' + id.parse(productId)));
    if (!parsed.success || parsed.data.id !== productId) shopierError('PRODUCT');
    return parsed.data;
  }
  async create(title: string, kurus: string, origin: string) {
    const result = await this.request('products', 'POST', {
      type: 'digital',
      title: 'SosyoSpark · ' + title,
      description:
        'Önce SosyoSpark web sitesinden ödeme kodu alın. Sepette yalnız bu üründen bir adet olmalı. Kodu sipariş notuna yapıştırın. Her satın alma için yeni kod gerekir.',
      customNote: 'SosyoSpark tek kullanımlık ödeme kodunu buraya yapıştırın.',
      customListing: true,
      stockQuantity: 9999,
      shippingPayer: 'sellerPays',
      media: [{ type: 'image', placement: 1, url: new URL('/icons/icon-512.png', origin).href }],
      priceData: priceData(kurus),
    });
    const parsed = z.object({ id }).safeParse(result);
    if (!parsed.success) shopierError('RESPONSE', 502);
    return parsed.data.id;
  }
  async sync(productId: string, kurus: string) {
    const current = await this.get(productId);
    if (current.priceData.price === kurus) return current;
    await this.request('products/' + productId, 'PUT', {
      priceData: { price: priceData(kurus).price, discount: false },
    });
    const checked = await this.get(productId);
    if (checked.priceData.price !== kurus) shopierError('PRICE');
    return checked;
  }
  // Keep the permissive, allowlisted display projection separate from strict fulfillment validation.
  async inspect(orderId: string, testProductId?: string) {
    const raw = await this.request('orders/' + id.parse(orderId));
    const data = orderDetail
      .omit({ refundPendingOrPaid: true, hasReturns: true })
      .extend({
        refunds: z.array(z.object({ status: z.string() })).nullish(),
        returns: z.array(z.unknown()).nullish(),
      })
      .safeParse(raw);
    if (!data.success || data.data.id !== orderId) shopierError('RESPONSE', 502);
    if (testProductId) this.assertTest(raw, orderId, testProductId);
    const order = orderDetail.parse({
      ...data.data,
      refundPendingOrPaid: !!data.data.refunds?.some((r) => r.status !== 'failed'),
      hasReturns: !!data.data.returns?.length,
    });
    const parsed = paidOrder.safeParse(raw);
    return { order, paid: parsed.success ? parsed.data : null };
  }
  async order(orderId: string) {
    const parsed = paidOrder.safeParse(await this.request('orders/' + id.parse(orderId)));
    if (!parsed.success || parsed.data.id !== orderId) shopierError('ORDER');
    return parsed.data;
  }
  async list(start: Date, end: Date, page: number) {
    const stamp = (d: Date) => d.toISOString().replace(/\.\d+Z$/, '+0000');
    const query = new URLSearchParams({
      dateStart: stamp(start),
      dateEnd: stamp(end),
      limit: '50',
      page: String(page),
      sort: 'dateDesc',
    });
    const result = await this.request('orders?' + query.toString());
    if (!Array.isArray(result)) shopierError('RESPONSE', 502);
    return result;
  }
}
