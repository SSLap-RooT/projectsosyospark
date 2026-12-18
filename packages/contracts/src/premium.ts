import { z } from 'zod';

export const premiumPlanCodeSchema = z.enum(['monthly', 'yearly']);
export const premiumSubscriptionStatusSchema = z.enum(['active', 'expired', 'cancelled']);

export const premiumPlanSchema = z.object({
  publicId: z.string().uuid(),
  code: premiumPlanCodeSchema,
  active: z.boolean(),
  priceKurus: z.string().regex(/^[1-9][0-9]*$/),
  durationDays: z.number().int().positive(),
});

export const premiumEntitlementSummarySchema = z.object({
  isPremium: z.boolean(),
  premiumExpiresAt: z.string().datetime().nullable(),
  groupCreationLimit: z.number().int().nonnegative(),
  postMediaLimit: z.number().int().nonnegative(),
  standardGroupCreationLimit: z.number().int().nonnegative(),
  premiumGroupCreationLimit: z.number().int().nonnegative(),
  standardPostMediaLimit: z.number().int().nonnegative(),
  premiumPostMediaLimit: z.number().int().nonnegative(),
  showcaseEnabled: z.boolean().default(true),
  dailyStoryLimit: z.number().int().positive().default(2),
  adFree: z.boolean().default(false),
  // Optional during deployments with an older API. These describe the offer, even for non-members.
  premiumAdFree: z.boolean().optional(),
  premiumBadgeEnabled: z.boolean().optional(),
  premiumShowcaseEnabled: z.boolean().optional(),
  standardDailyStoryLimit: z.number().int().positive().optional(),
  premiumDailyStoryLimit: z.number().int().positive().optional(),
  standardInterestPostDailyLimit: z.number().int().nonnegative().optional(),
  premiumInterestPostDailyLimit: z.number().int().nonnegative().optional(),
});

export const premiumStatusResponseSchema = z.object({
  status: premiumEntitlementSummarySchema.extend({
    activeSubscriptionPublicId: z.string().uuid().nullable(),
  }),
});

export const premiumPlansResponseSchema = z.object({
  plans: z.array(premiumPlanSchema),
});

export const purchasePremiumRequestSchema = z
  .object({
    planPublicId: z.string().uuid(),
    idempotencyKey: z.string().min(8).max(180),
  })
  .strict();

export const purchasePremiumResponseSchema = z.object({
  subscription: z.object({
    publicId: z.string().uuid(),
    status: premiumSubscriptionStatusSchema,
    startsAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
    planCode: premiumPlanCodeSchema,
  }),
  status: premiumEntitlementSummarySchema,
});

export const premiumHistoryResponseSchema = z.object({
  history: z.array(
    z.object({
      subscriptionPublicId: z.string().uuid(),
      eventType: z.string(),
      planCode: premiumPlanCodeSchema.optional(),
      startsAt: z.string().datetime().optional(),
      expiresAt: z.string().datetime().optional(),
      source: z.enum(['purchase', 'admin', 'google_play']).optional(),
      createdAt: z.string().datetime(),
    }),
  ),
});

export const updatePremiumSettingsSchema = z
  .object({
    standardGroupCreationLimit: z.number().int().min(0).max(2147483647).optional(),
    premiumGroupCreationLimit: z.number().int().min(0).max(2147483647).optional(),
    standardPostMediaLimit: z.number().int().min(0).max(4).optional(),
    premiumPostMediaLimit: z.number().int().min(0).max(4).optional(),
    standardInterestPostDailyLimit: z.number().int().min(0).max(1000).optional(),
    premiumInterestPostDailyLimit: z.number().int().min(0).max(1000).optional(),
    showcaseEnabled: z.boolean().optional(),
    premiumAdFree: z.boolean().optional(),
    premiumBadgeEnabled: z.boolean().optional(),
    standardDailyStoryLimit: z.number().int().min(1).max(40).optional(),
    premiumDailyStoryLimit: z.number().int().min(1).max(40).optional(),
  })
  .strict();

export const premiumSettingsResponseSchema = z.object({
  settings: updatePremiumSettingsSchema.required().strip(),
});

export const updatePremiumPlanSchema = z
  .object({
    active: z.boolean().optional(),
    priceKurus: z
      .string()
      .regex(/^[1-9][0-9]*$/)
      .optional(),
    durationDays: z.number().int().positive().optional(),
  })
  .strict();

export type PremiumEntitlementSummary = z.infer<typeof premiumEntitlementSummarySchema>;
export type PurchasePremiumRequest = z.infer<typeof purchasePremiumRequestSchema>;
export type UpdatePremiumSettings = z.infer<typeof updatePremiumSettingsSchema>;
export type UpdatePremiumPlan = z.infer<typeof updatePremiumPlanSchema>;
