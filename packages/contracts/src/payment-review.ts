import { z } from 'zod';
const orderId = z.string().regex(/^[1-9]\d{0,39}$/);
export const paymentSearch = z
  .object({
    search: z.string().trim().max(120),
    provider: z.enum(['all', 'shopier', 'google_play', 'iyzico', 'paytr']),
    page: z.number().int().min(1).max(100000),
  })
  .strict();
export type PaymentSearch = z.infer<typeof paymentSearch>;
export const paymentRequest = z.discriminatedUnion('action', [
  z.object({ action: z.literal('view'), ref: z.string().uuid() }).strict(),
  z.object({ action: z.literal('verify'), orderId }).strict(),
  z.object({ action: z.literal('checkTestOrder'), orderId, productId: orderId }).strict(),
]);
export type PaymentRequest = z.infer<typeof paymentRequest>;
const text = z.string().nullable();
const date = z.string().datetime();
const summary = z.object({
  ref: z.string().uuid(),
  orderId: text,
  provider: z.string(),
  amountKurus: z.string(),
  currency: z.string(),
  purpose: z.string(),
  quantity: text,
  durationDays: text,
  username: text,
  organization: text,
  recordedAt: date,
  test: z.boolean(),
  refundedAt: date.nullable(),
});
export const paymentResults = z.object({ items: z.array(summary), more: z.boolean() });
export type PaymentResults = z.infer<typeof paymentResults>;
export const paymentRecord = summary.extend({
  createdAt: date,
  productId: text,
  name: text,
  email: text,
  organizationId: text,
  acceptedAt: date.nullable(),
  version: text,
});
const contact = z
  .object({
    firstName: z.string().nullish(),
    lastName: z.string().nullish(),
    email: z.string().nullish(),
    phone: z.string().nullish(),
  })
  .nullish();
export const orderDetail = z.object({
  id: orderId,
  paymentStatus: z.string(),
  dateCreated: z.string(),
  currency: z.enum(['TRY', 'USD', 'EUR']),
  installments: z.boolean().nullish(),
  status: z.string().nullish(),
  note: z.string().nullish(),
  totals: z.object({
    total: z.string(),
    subtotal: z.string(),
    shipping: z.string().nullish(),
    discount: z.string().nullish(),
  }),
  shippingInfo: contact,
  billingInfo: contact,
  lineItems: z.array(
    z.object({
      productId: z.string(),
      title: z.string().nullish(),
      quantity: z.number().int(),
      price: z.string(),
    }),
  ),
  refundPendingOrPaid: z.boolean(),
  hasReturns: z.boolean(),
});
export const paymentReview = z.object({
  record: paymentRecord.nullable(),
  order: orderDetail.nullable(),
  outcome: z.enum(['record', 'verified', 'test', 'unmatched', 'invalid', 'unavailable']),
  checkedAt: date,
});
export type PaymentReview = z.infer<typeof paymentReview>;
