import { z } from 'zod';
export const shopierSku = z.enum([
  'rights-1',
  'rights-3',
  'rights-5',
  'rights-10',
  'monthly',
  'yearly',
]);
export type ShopierSku = z.infer<typeof shopierSku>;
const id = z.string().regex(/^[1-9][0-9]{0,39}$/);
const price = z.string().regex(/^[1-9][0-9]{0,9}$/);
export const shopierMode = z.enum(['manual', 'automatic']);
export type ShopierMode = z.infer<typeof shopierMode>;
export const shopierProductUrl = (productId: string) =>
  'https://www.shopier.com/' + id.parse(productId);
export const shopierAction = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('connect'),
      mode: shopierMode.optional(),
      token: z
        .string()
        .trim()
        .min(12)
        .max(2048)
        .regex(/^[!-~]+$/),
    })
    .strict(),
  z.object({ action: z.literal('mode'), mode: shopierMode }).strict(),
  z
    .object({
      action: z.literal('manualLink'),
      sku: shopierSku,
      productId: id,
      previousProductId: id.nullable(),
      priceKurus: price,
      confirmed: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal('unlink'), sku: shopierSku, productId: id }).strict(),
  z.object({ action: z.literal('checkTestOrder'), orderId: id, productId: id }).strict(),
  z.object({ action: z.literal('enable'), enabled: z.boolean() }).strict(),
  z.object({ action: z.literal('release'), sku: shopierSku }).strict(),
  z.object({ action: z.literal('create'), sku: shopierSku }).strict(),
  z.object({ action: z.literal('link'), sku: shopierSku, productId: id }).strict(),
  z
    .object({
      action: z.literal('price'),
      mode: shopierMode.optional(),
      sku: shopierSku,
      priceKurus: price,
    })
    .strict(),
  z.object({ action: z.literal('sync'), sku: shopierSku }).strict(),
  z.object({ action: z.literal('verify'), orderId: id }).strict(),
]);
export type ShopierAction = z.infer<typeof shopierAction>;
export const checkoutTermsVersion = '2026-12-19';
export const shopierAgreements = z
  .object({
    distanceSale: z.literal(true),
    delivery: z.literal(true),
    version: z.literal(checkoutTermsVersion),
  })
  .strict();
export const shopierCheckout = z
  .object({
    sku: shopierSku,
    organizationProfilePublicId: z.string().uuid().optional(),
    expectedPriceKurus: price,
    agreements: shopierAgreements,
  })
  .strict()
  .refine((v) => v.sku.startsWith('rights-') === !!v.organizationProfilePublicId);
export type ShopierCheckout = z.infer<typeof shopierCheckout>;
export const shopierOffer = z.object({
  sku: shopierSku,
  title: z.string(),
  priceKurus: price,
  available: z.boolean(),
});
export type ShopierOffer = z.infer<typeof shopierOffer>;
export const shopierSettings = z.object({
  mode: shopierMode,
  connected: z.boolean(),
  enabled: z.boolean(),
  pending: z.number(),
  offers: z.array(
    shopierOffer.extend({
      productId: id.nullable(),
      creating: z.boolean(),
      syncedAt: z.string().nullable(),
    }),
  ),
});
export type ShopierSettings = z.infer<typeof shopierSettings>;
export const shopierTicket = z.object({
  publicId: z.string().uuid(),
  code: z.string().regex(/^SS-[A-F0-9]{24}$/),
  url: z
    .string()
    .url()
    .refine((v) => {
      if (!URL.canParse(v)) return false;
      const u = new URL(v);
      return (
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        !u.port &&
        ['shopier.com', 'www.shopier.com'].includes(u.hostname)
      );
    }),
  expiresAt: z.string().datetime(),
});
export type ShopierTicket = z.infer<typeof shopierTicket>;
