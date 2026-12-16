import { z } from 'zod';
import { adPackageSchema } from './participation.js';

export const adScopeSchema = z.enum(['province', 'district']);
export const adStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'scheduled',
  'active',
  'completed',
  'cancelled',
  'suspended',
]);

export const adPricingRuleSchema = z.object({
  publicId: adPackageSchema,
  scope: adScopeSchema,
  durationDays: z.number().int().positive(),
  priceKurus: z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .nullable(),
  active: z.boolean(),
});

export const adCampaignSchema = z.object({
  purchased: z.boolean().optional(),
  publicId: z.string().uuid(),
  organizationProfilePublicId: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  targetScope: adScopeSchema,
  provinceId: z.string().uuid(),
  districtId: z.string().uuid().nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  status: adStatusSchema,
  priceKurus: z.string(),
  imageUrl: z.string().nullable(),
  imageMobileUrl: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const sponsoredFeedItemSchema = z.object({
  managed: z.boolean().optional(),
  type: z.literal('sponsored'),
  publicId: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  labelKey: z.literal('sponsored'),
  targetScope: z.enum(['province', 'district', 'custom']),
  targetUrl: z.string().max(1000).nullable().optional(),
  imageUrl: z.string().nullable(),
  imageMobileUrl: z.string().nullable(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  ctaLabel: z.string(),
  ctaPath: z.string(),
});

export const adPlacementResponseSchema = z.object({
  ads: z.array(sponsoredFeedItemSchema),
});

export const adDeliveryKindSchema = z.enum(['impression', 'click']);
export const adDeliveryResponseSchema = z.object({ ok: z.literal(true) });

export const adPricingResponseSchema = z.object({ pricing: z.array(adPricingRuleSchema) });
export const adCampaignResponseSchema = z.object({ campaign: adCampaignSchema });
export const adCampaignsResponseSchema = z.object({
  totals: z
    .array(z.object({ profile: z.string().uuid(), active: z.number(), scheduled: z.number() }))
    .optional(),
  campaigns: z.array(adCampaignSchema),
});

export const createAdCampaignSchema = z
  .object({
    organizationProfilePublicId: z.string().uuid(),
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(500),
    pricingRulePublicId: adPackageSchema,
    targetScope: adScopeSchema,
    provinceId: z.string().uuid(),
    districtId: z.string().uuid().nullable().optional(),
    startsAt: z.string().datetime(),
  })
  .strict();

export const updateAdCampaignSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    body: z.string().trim().min(3).max(500).optional(),
    startsAt: z.string().datetime().optional(),
  })
  .strict();

export const rejectAdCampaignSchema = z.object({ reason: z.string().trim().min(3).max(1000) });

export const activateAdCampaignSchema = z
  .object({ idempotencyKey: z.string().min(8).max(180) })
  .strict();

export const updateAdPricingRuleSchema = z
  .object({
    priceKurus: z.string().regex(/^[1-9][0-9]*$/),
  })
  .strict();

export type CreateAdCampaign = z.infer<typeof createAdCampaignSchema>;
export type UpdateAdCampaign = z.infer<typeof updateAdCampaignSchema>;
export type ActivateAdCampaign = z.infer<typeof activateAdCampaignSchema>;
export type UpdateAdPricingRule = z.infer<typeof updateAdPricingRuleSchema>;
export type SponsoredFeedItem = z.infer<typeof sponsoredFeedItemSchema>;
