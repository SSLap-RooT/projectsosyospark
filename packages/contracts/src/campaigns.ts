import { z } from 'zod';

export const CAMPAIGN_TITLE_MAX_LENGTH = 120;
export const CAMPAIGN_DESCRIPTION_MAX_LENGTH = 2000;
export const CAMPAIGN_BENEFIT_MAX_LENGTH = 240;
export const CAMPAIGN_TERMS_MAX_LENGTH = 4000;

export const promoCampaignStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'changes_requested',
  'approved',
  'rejected',
  'active',
  'paused',
  'expired',
  'cancelled',
]);

export const promoCampaignCategorySchema = z.enum([
  'food',
  'beverage',
  'retail',
  'services',
  'events',
  'other',
]);

export const promoParticipationStatusSchema = z.enum([
  'issued',
  'redeemed',
  'expired',
  'cancelled',
]);

export const promoCampaignFilterSchema = z.enum(['new', 'ending_soon', 'nearby']);

const geoPlaceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
});

export const promoCampaignSchema = z.object({
  publicId: z.string().uuid(),
  organizationPublicId: z.string().uuid(),
  organizationProfilePublicId: z.string().uuid(),
  organizationSlug: z.string(),
  organizationName: z.string(),
  organizationLogoUrl: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  benefitText: z.string(),
  termsText: z.string(),
  category: promoCampaignCategorySchema,
  imageUrl: z.string().nullable(),
  province: geoPlaceSchema,
  district: geoPlaceSchema.nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  status: promoCampaignStatusSchema,
  viewerJoined: z.boolean(),
  participantCount: z.number().int().nonnegative().optional(),
  expiredCount: z.number().int().nonnegative().optional(),
  redeemedCount: z.number().int().nonnegative().optional(),
  rejectionReason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
  revision: z.number().int().positive().default(1),
});

export const promoParticipationSchema = z.object({
  publicId: z.string().uuid(),
  campaignPublicId: z.string().uuid(),
  campaignTitle: z.string(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  code: z.string(),
  status: promoParticipationStatusSchema,
  termsText: z.string(),
  benefitText: z.string(),
  expiresAt: z.string().datetime(),
  redeemedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const promoCampaignsQuerySchema = z.object({
  period: z.enum(['active', 'past']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
  category: promoCampaignCategorySchema.optional(),
  districtId: z.string().uuid().optional(),
  filter: promoCampaignFilterSchema.optional(),
  organizationSlug: z.string().min(1).max(160).optional(),
});

export const createPromoCampaignSchema = z
  .object({
    organizationProfilePublicId: z.string().uuid(),
    title: z.string().trim().min(3).max(CAMPAIGN_TITLE_MAX_LENGTH),
    description: z.string().trim().min(3).max(CAMPAIGN_DESCRIPTION_MAX_LENGTH),
    benefitText: z.string().trim().min(3).max(CAMPAIGN_BENEFIT_MAX_LENGTH),
    termsText: z.string().trim().min(3).max(CAMPAIGN_TERMS_MAX_LENGTH),
    category: promoCampaignCategorySchema,
    provinceId: z.string().uuid(),
    districtId: z.string().uuid().nullable().optional(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  })
  .strict();

export const updatePromoCampaignSchema = z
  .object({
    title: z.string().trim().min(3).max(CAMPAIGN_TITLE_MAX_LENGTH).optional(),
    description: z.string().trim().min(3).max(CAMPAIGN_DESCRIPTION_MAX_LENGTH).optional(),
    benefitText: z.string().trim().min(3).max(CAMPAIGN_BENEFIT_MAX_LENGTH).optional(),
    termsText: z.string().trim().min(3).max(CAMPAIGN_TERMS_MAX_LENGTH).optional(),
    category: promoCampaignCategorySchema.optional(),
    districtId: z.string().uuid().nullable().optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'EMPTY_UPDATE' });

export const redeemPromoCampaignSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^SPK-[A-HJ-NP-Z2-9]{6}$/),
  })
  .strict();

export const reviewPromoCampaignSchema = z
  .object({ revision: z.number().int().positive() })
  .strict();

export const rejectPromoCampaignSchema = reviewPromoCampaignSchema.extend({
  reason: z.string().trim().min(3).max(1000),
});

export const promoCampaignResponseSchema = z.object({ campaign: promoCampaignSchema });

/** Girişsiz ziyaretçiler için salt-okunur kampanya önizlemesi (SEO). */
export const publicCampaignPreviewSchema = z.object({
  publicId: z.string().uuid(),
  organizationSlug: z.string(),
  organizationName: z.string(),
  organizationLogoUrl: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  benefitText: z.string(),

  termsText: z.string(),
  category: promoCampaignCategorySchema,
  status: promoCampaignStatusSchema,
  imageUrl: z.string().nullable(),
  provinceName: z.string(),
  provinceSlug: z.string(),
  districtName: z.string().nullable(),
  districtSlug: z.string().nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export const publicCampaignPreviewResponseSchema = z.object({
  campaign: publicCampaignPreviewSchema,
});
export type PublicCampaignPreview = z.infer<typeof publicCampaignPreviewSchema>;
export const promoCampaignsResponseSchema = z.object({
  activeCount: z.number().int().optional(),
  campaigns: z.array(promoCampaignSchema),
  nextCursor: z.string().uuid().nullable(),
});
export const promoParticipationResponseSchema = z.object({
  participation: promoParticipationSchema,
});
export const promoParticipationsResponseSchema = z.object({
  participations: z.array(promoParticipationSchema),
});
export const promoRedeemLookupResponseSchema = z.object({
  participation: promoParticipationSchema,
  userDisplayName: z.string(),
  campaign: promoCampaignSchema,
});
export const promoCampaignOkResponseSchema = z.object({ ok: z.literal(true) });

export type PromoCampaignStatus = z.infer<typeof promoCampaignStatusSchema>;
export type PromoCampaignCategory = z.infer<typeof promoCampaignCategorySchema>;
export type PromoParticipationStatus = z.infer<typeof promoParticipationStatusSchema>;
export type PromoCampaign = z.infer<typeof promoCampaignSchema>;
export type PromoParticipation = z.infer<typeof promoParticipationSchema>;
export type PromoCampaignsQuery = z.infer<typeof promoCampaignsQuerySchema>;
export type CreatePromoCampaign = z.infer<typeof createPromoCampaignSchema>;
export type UpdatePromoCampaign = z.infer<typeof updatePromoCampaignSchema>;
export type RedeemPromoCampaign = z.infer<typeof redeemPromoCampaignSchema>;
