import { z } from 'zod';
import { groupMembershipRoleSchema } from './groups.js';

export const GROUP_CHAT_MESSAGE_MAX_LENGTH = 2000;
export const GROUP_CHANNEL_TOPIC_MAX_LENGTH = 240;

export const groupChannelSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const createGroupChannelSchema = z
  .object({
    slug: groupChannelSlugSchema,
    topic: z.string().trim().max(GROUP_CHANNEL_TOPIC_MAX_LENGTH).nullable().optional(),
  })
  .strict();

export const updateGroupChannelSchema = z
  .object({
    topic: z.string().trim().max(GROUP_CHANNEL_TOPIC_MAX_LENGTH).nullable().optional(),
    status: z.enum(['active', 'archived']).optional(),
  })
  .strict();

export const sendGroupChatMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(GROUP_CHAT_MESSAGE_MAX_LENGTH),
    replyToPublicId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const groupChatMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(40),
  cursor: z.string().min(1).max(512).optional(),
});

export const groupChannelSchema = z.object({
  slug: z.string(),
  name: z.string(),
  topic: z.string().nullable(),
  isDefault: z.boolean(),
  status: z.enum(['active', 'archived']),
  lastMessagePreview: z.string().nullable(),
  lastMessageAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});

export const groupChatMemberSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  role: groupMembershipRoleSchema,
  present: z.boolean(),
});

export const groupChatMessageSchema = z.object({
  publicId: z.string().uuid(),
  senderUsername: z.string(),
  body: z.string().nullable(),
  deleted: z.boolean(),
  mine: z.boolean(),
  replyTo: z
    .object({
      publicId: z.string().uuid(),
      senderUsername: z.string(),
      body: z.string().nullable(),
      deleted: z.boolean(),
    })
    .nullable(),
  createdAt: z.string().datetime(),
});

export const groupChatRoomSchema = z.object({
  groupSlug: z.string(),
  groupName: z.string(),
  channelSlug: z.string(),
  lastMessagePreview: z.string().nullable(),
  lastMessageAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
});

export const groupChatRoomsResponseSchema = z.object({
  rooms: z.array(groupChatRoomSchema),
});

export const groupChannelsResponseSchema = z.object({
  groupSlug: z.string(),
  groupName: z.string(),
  viewerRole: groupMembershipRoleSchema,
  viewerCanCreateChannel: z.boolean(),
  viewerCanModerate: z.boolean(),
  channels: z.array(groupChannelSchema),
  members: z.array(groupChatMemberSchema),
});

export const groupChatMessagesResponseSchema = z.object({
  messages: z.array(groupChatMessageSchema),
  nextCursor: z.string().nullable(),
});

export const groupChatMessageResponseSchema = z.object({
  message: groupChatMessageSchema,
});

export const groupChannelResponseSchema = z.object({
  channel: groupChannelSchema,
});

export const groupChatOkResponseSchema = z.object({ ok: z.literal(true) });

export type GroupChannel = z.infer<typeof groupChannelSchema>;
export type GroupChatMember = z.infer<typeof groupChatMemberSchema>;
export type GroupChatMessage = z.infer<typeof groupChatMessageSchema>;
export type GroupChatRoom = z.infer<typeof groupChatRoomSchema>;
export type GroupChannelsResponse = z.infer<typeof groupChannelsResponseSchema>;
