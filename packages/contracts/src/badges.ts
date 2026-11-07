import { z } from 'zod';

export const badgeCategorySchema = z.enum(['event', 'community', 'social', 'campaign']);

export const badgeRequirementTypeSchema = z.enum([
  'event_attendance_count',
  'verified_attendance_count',
  'group_created_count',
  'group_membership_count',
  'post_count',
  'campaign_participation_count',
  'campaign_redeem_count',
  'friendship_count',
  'previously_banned',
  'reliable_participant',
  'weekly_individual_host',
  'event_category_explorer',
  'daily_active_user',
  'platform_super_admin',
  'weekly_group_host',
  'low_trust',
  'province_responsible',
  'district_responsible',
  'active_premium',
  'city_explorer',
  'group_spokesperson',
  // Koşulsuz rozet: hiçbir uygunluk kuralı hesaplanmaz, rozet yalnızca
  // yönetici tarafından elle verilir.
  'manual_assignment',
]);

export const fixedBadgeRequirementTypes = [
  'previously_banned',
  'reliable_participant',
  'weekly_individual_host',
  'event_category_explorer',
  'daily_active_user',
  'platform_super_admin',
  'weekly_group_host',
  'low_trust',
  'province_responsible',
  'district_responsible',
  'active_premium',
  'city_explorer',
  'group_spokesperson',
] as const;

export function isFixedBadgeRequirement(type: string): boolean {
  return (fixedBadgeRequirementTypes as readonly string[]).includes(type);
}

/**
 * Koşulsuz rozet türü: kullanıcı hiçbir şey yapmadan yönetici tarafından verilir.
 *
 * `fixedBadgeRequirementTypes` otomatik hesaplanan türleri listeler ve elle
 * atanamaz; bu tür ise tam tersidir — hiç hesaplanmaz, yalnızca elle atanır.
 * İkisi bu yüzden ayrı tutulur: otomatik yenileme (`refreshBadges`) bu türü
 * görmezden gelmeli, atama ucu ise kabul etmelidir.
 */
export function isManualBadgeRequirement(type: string): boolean {
  return type === 'manual_assignment';
}

/**
 * Rozetin kazanılması bir sayıya bağlı mı? Koşulsuz ve otomatik türlerde eşik
 * anlamsızdır; sunucu ve form bu değerleri 1'de sabitler.
 */
export function requiresBadgeThreshold(type: string): boolean {
  return !isFixedBadgeRequirement(type) && !isManualBadgeRequirement(type);
}

export const localizedTextSchema = z.object({
  tr: z.string(),
  en: z.string(),
  de: z.string(),
});

export const userBadgeSchema = z.object({
  slug: z.string(),
  category: badgeCategorySchema,
  name: localizedTextSchema,
  description: localizedTextSchema,
  earnedAt: z.string().datetime(),
  source: z.string(),
  iconUrl: z.string().nullable().default(null),
});

export const userBadgesResponseSchema = z.object({
  badges: z.array(userBadgeSchema),
});

export const badgeDefinitionSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  category: badgeCategorySchema,
  name: localizedTextSchema,
  description: localizedTextSchema,
  sortOrder: z.number().int(),
  active: z.boolean(),
  requirementType: badgeRequirementTypeSchema,
  requirementThreshold: z.number().int().positive(),
  iconUrl: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const badgeDefinitionsResponseSchema = z.object({
  badges: z.array(badgeDefinitionSchema),
});

export const badgeDefinitionResponseSchema = z.object({
  badge: badgeDefinitionSchema,
});

/** Public catalogue: no admin identifiers, audit data or private award reasons. */
export const memberBadgeSchema = userBadgeSchema.omit({ source: true, earnedAt: true }).extend({
  earnedAt: z.string().datetime().nullable(),
  requirementType: z.union([badgeRequirementTypeSchema, z.literal('local_news_approved_count')]),
  requirementThreshold: z.number().int().positive(),
});
export const memberBadgesResponseSchema = z.object({ badges: z.array(memberBadgeSchema) });
export type MemberBadge = z.infer<typeof memberBadgeSchema>;

export const createBadgeDefinitionRequestSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/),
    category: badgeCategorySchema,
    name: localizedTextSchema,
    description: localizedTextSchema,
    sortOrder: z.number().int().min(0).max(9999).optional(),
    active: z.boolean().optional(),
    requirementType: badgeRequirementTypeSchema,
    // Koşulsuz rozette sayı anlamsızdır; sunucu 1 yazar. Diğer türlerde
    // eşik zorunludur, aksi hâlde rozet sessizce 0/1 ile karşılaştırılırdı.
    requirementThreshold: z.number().int().positive().max(10_000).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (requiresBadgeThreshold(value.requirementType) && value.requirementThreshold === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['requirementThreshold'],
        message: 'Bu rozet türü için gereken sayı zorunludur.',
      });
    }
  });

export const updateBadgeDefinitionRequestSchema = z
  .object({
    category: badgeCategorySchema.optional(),
    name: localizedTextSchema.optional(),
    description: localizedTextSchema.optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    active: z.boolean().optional(),
    requirementType: badgeRequirementTypeSchema.optional(),
    requirementThreshold: z.number().int().positive().max(10_000).optional(),
  })
  .strict();

export type BadgeCategory = z.infer<typeof badgeCategorySchema>;
export type BadgeRequirementType = z.infer<typeof badgeRequirementTypeSchema>;
export type LocalizedText = z.infer<typeof localizedTextSchema>;
export type UserBadge = z.infer<typeof userBadgeSchema>;
export type BadgeDefinition = z.infer<typeof badgeDefinitionSchema>;
export type CreateBadgeDefinitionRequest = z.infer<typeof createBadgeDefinitionRequestSchema>;
export type UpdateBadgeDefinitionRequest = z.infer<typeof updateBadgeDefinitionRequestSchema>;
