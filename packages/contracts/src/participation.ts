import { z } from 'zod';

export const participationPackageSchema = z.union([
  z.literal(1),
  z.literal(3),
  z.literal(5),
  z.literal(10),
]);

export function participationPackagePrice(quantity: unknown): string {
  return (BigInt(participationPackageSchema.parse(quantity)) * 10000n).toString();
}

export const participationAccountSchema = z.object({
  organizationProfilePublicId: z.string().uuid(),
  availableCredits: z.number().int().nonnegative(),
  reservedCredits: z.number().int().nonnegative(),
});

export const participationMovementTypeSchema = z.enum([
  'PURCHASE',
  'RESERVE',
  'RELEASE',
  'CONSUME',
]);
export const participationMovementSchema = z.object({
  publicId: z.string().uuid(),
  type: participationMovementTypeSchema,
  quantity: z.number().int().positive(),
  reason: z.string(),
  auctionPublicId: z.string().uuid().nullable(),
  paymentPublicId: z.string().uuid().nullable(),
  reference: z.string(),
  createdAt: z.string().datetime(),
});

export const participationAccountResponseSchema = z.object({
  account: participationAccountSchema,
  movements: z.array(participationMovementSchema),
});

export const adPackageSchema = z.enum(['weekly', 'monthly']);
export const AD_PACKAGE_DAYS = { weekly: 7, monthly: 30 } as const;
export const requiredParticipationCreditsSchema = z.number().int().positive().max(2147483647);
