import { z } from 'zod';

export const systemMessageTemplateKeySchema = z.enum([
  'welcome',
  'organization_approved',
  'organization_rejected',
  'organization_changes_requested',
  'campaign_approved',
  'campaign_rejected',
  'premium_ending',
  'moderation_decision',
  'auction_result',
  'payment_notice',
  'community_role_approved',
  'community_role_rejected',
  'custom',
]);

export const systemMessageSchema = z.object({
  publicId: z.string().uuid(),
  templateKey: systemMessageTemplateKeySchema,
  subject: z.string(),
  body: z.string(),
  preview: z.string(),
  senderLabel: z.string(),
  entityType: z.string().nullable(),
  entityPublicId: z.string().uuid().nullable(),
  ctaLabel: z.string().nullable(),
  ctaPath: z.string().nullable(),
  readAt: z.string().datetime().nullable(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const systemMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
  archived: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .optional(),
  unread: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .optional(),
});

export const systemMessagesResponseSchema = z.object({
  messages: z.array(systemMessageSchema),
  nextCursor: z.string().uuid().nullable(),
  unreadCount: z.number().int().nonnegative(),
});

export const systemMessageResponseSchema = z.object({
  message: systemMessageSchema,
});

export const systemMessageUnreadCountResponseSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const systemMessageOkResponseSchema = z.object({ ok: z.literal(true) });

export type SystemMessageTemplateKey = z.infer<typeof systemMessageTemplateKeySchema>;
export type SystemMessage = z.infer<typeof systemMessageSchema>;
export type SystemMessagesQuery = z.infer<typeof systemMessagesQuerySchema>;
