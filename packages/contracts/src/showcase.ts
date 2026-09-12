import { z } from 'zod';

export const showcaseItemTypeSchema = z.enum(['second_hand', 'handmade', 'new_unused']);
export const showcaseItemStatusSchema = z.enum([
  'draft',
  'active',
  'reserved',
  'sold',
  'archived',
  'removed',
]);
export const showcaseDeliveryMethodSchema = z.enum(['in_person', 'shipping', 'negotiable']);
export const showcaseAccessStateSchema = z.enum(['active', 'grace', 'expired']);

export const showcaseItemImageSchema = z.object({
  id: z.string().uuid(),
  imageKey: z.string(),
  imageUrl: z.string(),
  sortOrder: z.number().int().min(0).max(4),
  createdAt: z.string().datetime(),
});

export const showcaseOwnerSummarySchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  avatarInitials: z.string().min(1).max(2),
  memberSince: z.string().datetime(),
});

export const showcaseItemLocationSchema = z.object({
  provinceId: z.string().uuid(),
  provinceName: z.string(),
  districtId: z.string().uuid(),
  districtName: z.string(),
});

export const showcaseItemSummarySchema = z.object({
  publicId: z.string().uuid(),
  title: z.string(),
  itemType: showcaseItemTypeSchema,
  priceKurus: z.string().regex(/^[1-9][0-9]*$/),
  status: showcaseItemStatusSchema,
  deliveryMethod: showcaseDeliveryMethodSchema,
  coverImageUrl: z.string().nullable(),
  location: showcaseItemLocationSchema,
  createdAt: z.string().datetime(),
});

export const showcaseItemDetailSchema = z.object({
  publicId: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  itemType: showcaseItemTypeSchema,
  priceKurus: z.string().regex(/^[1-9][0-9]*$/),
  status: showcaseItemStatusSchema,
  deliveryMethod: showcaseDeliveryMethodSchema,
  images: z.array(showcaseItemImageSchema),
  location: showcaseItemLocationSchema,
  owner: showcaseOwnerSummarySchema,
  isOwner: z.boolean(),
  canMessage: z.boolean(),
  conversationPublicId: z.string().uuid().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const createShowcaseItemRequestSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(5000),
    itemType: showcaseItemTypeSchema,
    priceKurus: z.string().regex(/^[1-9][0-9]*$/),
    deliveryMethod: showcaseDeliveryMethodSchema,
    provinceId: z.string().uuid().optional(),
    districtId: z.string().uuid().optional(),
  })
  .strict();

export const updateShowcaseItemRequestSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    itemType: showcaseItemTypeSchema.optional(),
    priceKurus: z
      .string()
      .regex(/^[1-9][0-9]*$/)
      .optional(),
    deliveryMethod: showcaseDeliveryMethodSchema.optional(),
    provinceId: z.string().uuid().optional(),
    districtId: z.string().uuid().optional(),
  })
  .strict();

export const showcaseItemsResponseSchema = z.object({
  items: z.array(showcaseItemSummarySchema),
  totalCount: z.number().int().nonnegative(),
  isOwner: z.boolean(),
  accessState: showcaseAccessStateSchema,
});

export const myShowcaseItemSummarySchema = showcaseItemSummarySchema.extend({
  imageCount: z.number().int().nonnegative(),
});

export const myShowcaseItemsResponseSchema = z.object({
  items: z.array(myShowcaseItemSummarySchema),
  activeCount: z.number().int().nonnegative(),
  maxActiveAllowed: z.number().int().default(10),
  accessState: showcaseAccessStateSchema,
});

export const showcaseItemResponseSchema = z.object({
  item: showcaseItemDetailSchema,
});

export const showcaseItemHeaderSchema = z.object({
  publicId: z.string().uuid(),
  title: z.string(),
  priceKurus: z.string(),
  status: showcaseItemStatusSchema,
  coverImageUrl: z.string().nullable(),
});

export const showcaseConversationSchema = z.object({
  publicId: z.string().uuid(),
  item: showcaseItemHeaderSchema,
  otherUser: z.object({
    userId: z.string().uuid(),
    username: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
  }),
  isSeller: z.boolean(),
  lastMessageAt: z.string().datetime().nullable(),
  lastMessagePreview: z.string().nullable(),
  unreadCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().datetime(),
});

export const showcaseConversationsResponseSchema = z.object({
  conversations: z.array(showcaseConversationSchema),
});

export const showcaseMessageSchema = z.object({
  publicId: z.string().uuid(),
  senderUserId: z.string().uuid(),
  senderUsername: z.string(),
  senderDisplayName: z.string(),
  senderAvatarUrl: z.string().nullable(),
  body: z.string(),
  isMine: z.boolean(),
  createdAt: z.string().datetime(),
});

export const showcaseMessagesResponseSchema = z.object({
  messages: z.array(showcaseMessageSchema),
  conversation: showcaseConversationSchema,
  canSendMessages: z.boolean(),
});

export const createShowcaseConversationRequestSchema = z
  .object({
    itemPublicId: z.string().uuid(),
    initialMessage: z.string().trim().min(1).max(2000),
  })
  .strict();

export const sendShowcaseMessageRequestSchema = z
  .object({
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

export const showcaseOkResponseSchema = z.object({
  ok: z.literal(true),
});

export type ShowcaseItemType = z.infer<typeof showcaseItemTypeSchema>;
export type ShowcaseItemStatus = z.infer<typeof showcaseItemStatusSchema>;
export type ShowcaseDeliveryMethod = z.infer<typeof showcaseDeliveryMethodSchema>;
export type ShowcaseAccessState = z.infer<typeof showcaseAccessStateSchema>;
export type ShowcaseItemImage = z.infer<typeof showcaseItemImageSchema>;
export type ShowcaseOwnerSummary = z.infer<typeof showcaseOwnerSummarySchema>;
export type ShowcaseItemLocation = z.infer<typeof showcaseItemLocationSchema>;
export type ShowcaseItemSummary = z.infer<typeof showcaseItemSummarySchema>;
export type ShowcaseItemDetail = z.infer<typeof showcaseItemDetailSchema>;
export type CreateShowcaseItemRequest = z.infer<typeof createShowcaseItemRequestSchema>;
export type UpdateShowcaseItemRequest = z.infer<typeof updateShowcaseItemRequestSchema>;
export type ShowcaseItemsResponse = z.infer<typeof showcaseItemsResponseSchema>;
export type MyShowcaseItemSummary = z.infer<typeof myShowcaseItemSummarySchema>;
export type MyShowcaseItemsResponse = z.infer<typeof myShowcaseItemsResponseSchema>;
export type ShowcaseItemResponse = z.infer<typeof showcaseItemResponseSchema>;
export type ShowcaseItemHeader = z.infer<typeof showcaseItemHeaderSchema>;
export type ShowcaseConversation = z.infer<typeof showcaseConversationSchema>;
export type ShowcaseConversationsResponse = z.infer<typeof showcaseConversationsResponseSchema>;
export type ShowcaseMessage = z.infer<typeof showcaseMessageSchema>;
export type ShowcaseMessagesResponse = z.infer<typeof showcaseMessagesResponseSchema>;
export type CreateShowcaseConversationRequest = z.infer<
  typeof createShowcaseConversationRequestSchema
>;
export type SendShowcaseMessageRequest = z.infer<typeof sendShowcaseMessageRequestSchema>;
