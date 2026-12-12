import { z } from 'zod';

export const mobileStoreProductSchema = z.enum([
  'premium_monthly',
  'premium_yearly',
  'participation_1',
  'participation_3',
  'participation_5',
  'participation_10',
]);
export type MobileStoreProduct = z.infer<typeof mobileStoreProductSchema>;
export const mobileStoreCatalogSchema = z.object({
  enabled: z.boolean(),
  products: z.array(z.object({ key: mobileStoreProductSchema, productId: z.string() })),
});
export const prepareMobileStorePurchaseSchema = z
  .object({
    product: mobileStoreProductSchema,
    organizationProfilePublicId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.product.startsWith('participation_') !== Boolean(input.organizationProfilePublicId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['organizationProfilePublicId'],
        message: 'STORE_PRODUCT_ACCOUNT_MISMATCH',
      });
    }
  });
export const mobileStoreCheckoutSchema = z.object({
  checkoutId: z.string().uuid(),
  productId: z.string(),
  accountId: z.string().regex(/^[a-f0-9]{64}$/),
});
export const verifyMobileStorePurchaseSchema = z
  .object({
    productId: z.string().regex(/^sosyospark_(premium_(monthly|yearly)|participation_(1|3|5|10))$/),
    purchaseToken: z
      .string()
      .min(10)
      .max(4096)
      .regex(/^[A-Za-z0-9._~-]+$/),
  })
  .strict();
export const mobileStorePurchaseResultSchema = z.object({
  status: z.enum(['completed', 'pending']),
  publicId: z.string().uuid().nullable(),
});
export type PrepareMobileStorePurchase = z.infer<typeof prepareMobileStorePurchaseSchema>;
export type VerifyMobileStorePurchase = z.infer<typeof verifyMobileStorePurchaseSchema>;
