import { z } from 'zod';

/**
 * İşletme gönderisi "Öne Çıkar" paketleri. Öne çıkarma ücreti işletmenin
 * katılım hakkı (participation credit) bakiyesinden düşülür.
 */
export const BOOST_PACKAGES = {
  '1_day': { days: 1, credits: 10 },
  '7_days': { days: 7, credits: 50 },
} as const;

export const boostPackageTypeSchema = z.enum(['1_day', '7_days']);

export function boostPackageCredits(packageType: keyof typeof BOOST_PACKAGES): number {
  return BOOST_PACKAGES[packageType].credits;
}

export function boostPackageDurationMs(packageType: keyof typeof BOOST_PACKAGES): number {
  return BOOST_PACKAGES[packageType].days * 24 * 60 * 60 * 1000;
}

export const boostPostRequestSchema = z
  .object({
    packageType: boostPackageTypeSchema,
  })
  .strict();

export const boostedPostStatusSchema = z.object({
  packageType: boostPackageTypeSchema,
  participationCost: z.number().int().positive(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  active: z.boolean(),
});

export const boostPostResponseSchema = z.object({
  boost: boostedPostStatusSchema.nullable(),
});

export type BoostPackageType = z.infer<typeof boostPackageTypeSchema>;
export type BoostPostRequest = z.infer<typeof boostPostRequestSchema>;
export type BoostedPostStatus = z.infer<typeof boostedPostStatusSchema>;
export type BoostPostResponse = z.infer<typeof boostPostResponseSchema>;
