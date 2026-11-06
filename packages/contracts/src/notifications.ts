import { z } from 'zod';
import { partialObject } from './partial.js';

export const notificationTypeSchema = z.enum([
  'system_message',
  'friend_request_received',
  'friend_request_accepted',
  'post_liked',
  'post_commented',
  'post_mentioned',
  'comment_mentioned',
  'group_membership',
  'event_update',
  'event_reminder',
  'organization_approval',
  'organization_announcement',
  'organization_campaign',
  'ad_approval',
  'auction_result',
  'eft_update',
  'premium_update',
  'moderation_update',
]);

export const notificationEntityTypeSchema = z.enum([
  'system_message',
  'user',
  'post',
  'comment',
  'group',
  'event',
  'organization_profile',
  'organization_announcement',
  'promo_campaign',
  'ad_campaign',
  'auction',
  'bank_transfer',
  'premium',
  'moderation',
  'story',
]);

export const notificationsQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const notificationSchema = z.object({
  publicId: z.string().uuid(),
  type: notificationTypeSchema,
  entityType: notificationEntityTypeSchema.nullable(),
  entityPublicId: z.string().uuid().nullable(),
  titleKey: z.string(),
  messageKey: z.string(),
  metadata: z.record(z.string(), z.unknown()),
  actor: z
    .object({
      userId: z.string().uuid(),
      username: z.string(),
      displayName: z.string(),
      avatarKey: z.string().nullable(),
    })
    .nullable(),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const notificationsResponseSchema = z.object({
  notifications: z.array(notificationSchema),
  nextCursor: z.string().nullable(),
});

export const unreadCountResponseSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const notificationPreferencesSchema = z.object({
  friendRequestReceived: z.boolean(),
  friendRequestAccepted: z.boolean(),
  postLiked: z.boolean(),
  postCommented: z.boolean(),
  postMentioned: z.boolean(),
  commentMentioned: z.boolean(),
  groupMembership: z.boolean(),
  eventUpdate: z.boolean(),
  organizationApproval: z.boolean(),
  organizationUpdates: z.boolean().default(true),
  adApproval: z.boolean(),
  auctionResult: z.boolean(),
  eftUpdate: z.boolean(),
  premiumUpdate: z.boolean(),
  moderationUpdate: z.boolean(),
});

export const notificationPreferencesResponseSchema = z.object({
  preferences: notificationPreferencesSchema,
});

export const updateNotificationPreferencesRequestSchema = partialObject(
  notificationPreferencesSchema,
);

export const notificationOkResponseSchema = z.object({
  ok: z.literal(true),
});

export type NotificationType = z.infer<typeof notificationTypeSchema>;
export type NotificationEntityType = z.infer<typeof notificationEntityTypeSchema>;
export type Notification = z.infer<typeof notificationSchema>;
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
