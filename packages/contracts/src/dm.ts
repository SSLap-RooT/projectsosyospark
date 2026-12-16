import { z } from 'zod';

export const DM_MESSAGE_MAX_LENGTH = 2000;

export const createDmConversationSchema = z
  .object({
    username: z.string().trim().min(3).max(32),
  })
  .strict();

export const sendDmMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(DM_MESSAGE_MAX_LENGTH),
  })
  .strict();

export const markDmReadSchema = z
  .object({ messagePublicId: z.string().uuid().optional() })
  .strict();

export const dmMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(30),
  cursor: z.string().min(1).max(512).optional(),
});

export const dmConversationsQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(512).optional(),
});

export const dmPeerSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatar: z.object({
    kind: z.literal('placeholder'),
    initials: z.string().min(1).max(2),
    avatarKey: z.string().nullable(),
    avatarUrl: z.string().nullable(),
  }),
});

export const dmConversationContextSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('direct') }),
  z.object({
    type: z.literal('event'),
    eventId: z.string().uuid(),
  }),
]);

export const dmConversationSchema = z.object({
  publicId: z.string().uuid(),
  context: dmConversationContextSchema.optional(),
  peer: dmPeerSchema,
  lastMessagePreview: z.string().nullable(),
  lastMessageAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  canSend: z.boolean(),
  cannotSendReason: z.enum(['unfriended', 'blocked', 'restricted', 'unavailable']).nullable(),
  createdAt: z.string().datetime(),
});

export const dmMessageSchema = z.object({
  publicId: z.string().uuid(),
  senderUsername: z.string(),
  body: z.string(),
  mine: z.boolean(),
  createdAt: z.string().datetime(),
  readAt: z.string().datetime().nullable().optional(),
});

export const dmConversationResponseSchema = z.object({
  conversation: dmConversationSchema,
});

export const dmConversationsResponseSchema = z.object({
  conversations: z.array(dmConversationSchema),
  nextCursor: z.string().nullable(),
});

export const dmMessagesResponseSchema = z.object({
  messages: z.array(dmMessageSchema),
  nextCursor: z.string().nullable(),
});

export const dmMessageResponseSchema = z.object({
  message: dmMessageSchema,
  conversation: dmConversationSchema,
});

export const dmOkResponseSchema = z.object({ ok: z.literal(true) });

export const messageUnreadCountsSchema = z.object({
  dm: z.number().int().nonnegative(),
  group: z.number().int().nonnegative(),
  system: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});

export type DmConversation = z.infer<typeof dmConversationSchema>;
export type DmConversationContext = z.infer<typeof dmConversationContextSchema>;
export type DmMessage = z.infer<typeof dmMessageSchema>;
export type MessageUnreadCounts = z.infer<typeof messageUnreadCountsSchema>;
