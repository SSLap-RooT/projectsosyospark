import { z } from 'zod';
import { badgeDefinitionSchema, userBadgeSchema } from './badges.js';
import { moderationSanctionSchema } from './moderation.js';
import { premiumPlanCodeSchema, premiumSubscriptionStatusSchema } from './premium.js';
import { postKindSchema, postScopeSchema, postStatusSchema } from './posts.js';

export const adminUserRoleSchema = z.enum([
  'standard_user',
  'district_admin',
  'province_admin',
  'super_admin',
]);

export const adminUserMembershipSchema = z.object({
  publicId: z.string().uuid(),
  planPublicId: z.string().uuid(),
  planCode: premiumPlanCodeSchema,
  status: premiumSubscriptionStatusSchema,
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  source: z.enum(['purchase', 'admin']),
  reason: z.string().nullable(),
});

export const adminUserManagementSchema = z.object({
  publicId: z.string().uuid(),
  email: z.string().email(),
  firstName: z.string(),
  lastName: z.string(),
  username: z.string(),
  avatarUrl: z.string().nullable(),
  accountStatus: z.enum(['active', 'suspended', 'disabled']),
  accountKind: z.enum(['member', 'business', 'institution']),
  role: adminUserRoleSchema,
  createdAt: z.string().datetime(),
  membership: adminUserMembershipSchema.nullable(),
  badges: z.array(userBadgeSchema),
  activeSanctions: z.array(moderationSanctionSchema),
});

export const adminUserManagementResponseSchema = z.object({ user: adminUserManagementSchema });

export const sendAdminSystemMessageSchema = z
  .object({
    subject: z.string().trim().min(1).max(180),
    body: z.string().trim().min(1).max(8000),
  })
  .strict();

export const grantAdminPremiumSchema = z
  .object({
    planPublicId: z.string().uuid(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const revokeAdminPremiumSchema = z
  .object({ reason: z.string().trim().min(1).max(1000) })
  .strict();

export const assignAdminUserBadgeSchema = z
  .object({ badgePublicId: z.string().uuid(), reason: z.string().trim().max(1000).optional() })
  .strict();

export const adminUserBadgesResponseSchema = z.object({ badges: z.array(userBadgeSchema) });
export const adminUserBadgeCatalogResponseSchema = z.object({
  badges: z.array(badgeDefinitionSchema),
});

export const adminUserPostsQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export const adminUserPostSchema = z.object({
  publicId: z.string().uuid(),
  body: z.string().nullable(),
  scope: postScopeSchema,
  kind: postKindSchema,
  status: postStatusSchema,
  publishedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
  mediaThumbnailUrl: z.string().nullable(),
  group: z.object({ publicId: z.string().uuid(), name: z.string() }).nullable(),
  event: z.object({ publicId: z.string().uuid(), title: z.string() }).nullable(),
  organization: z.object({ publicId: z.string().uuid(), name: z.string() }).nullable(),
});

export const adminUserPostsResponseSchema = z.object({
  posts: z.array(adminUserPostSchema),
  nextCursor: z.string().nullable(),
});

export const removeAdminUserPostSchema = z
  .object({ reason: z.string().trim().min(1).max(1000) })
  .strict();

export const adminActionOkResponseSchema = z.object({ ok: z.literal(true) });

export type AdminUserManagement = z.infer<typeof adminUserManagementSchema>;
export type AdminUserPost = z.infer<typeof adminUserPostSchema>;
export type SendAdminSystemMessage = z.infer<typeof sendAdminSystemMessageSchema>;
export type GrantAdminPremium = z.infer<typeof grantAdminPremiumSchema>;
export type RevokeAdminPremium = z.infer<typeof revokeAdminPremiumSchema>;
export type AssignAdminUserBadge = z.infer<typeof assignAdminUserBadgeSchema>;
export type RemoveAdminUserPost = z.infer<typeof removeAdminUserPostSchema>;
