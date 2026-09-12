import { z } from 'zod';
import { promoCampaignSchema } from './campaigns.js';
import { eventSchema } from './events.js';
import { groupSchema } from './groups.js';
import { publicOrganizationProfileSchema } from './organizations.js';
import { postSchema } from './posts.js';

import { showcaseItemSummarySchema } from './showcase.js';

export const savedEntityTypeSchema = z.enum([
  'post',
  'event',
  'group',
  'organization',
  'campaign',
  'showcase_item',
]);

export const savedItemsQuerySchema = z.object({
  type: savedEntityTypeSchema.optional(),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const saveItemRequestSchema = z
  .object({
    entityType: savedEntityTypeSchema,
    publicId: z.string().uuid(),
  })
  .strict();

export const savedItemSchema = z.object({
  entityType: savedEntityTypeSchema,
  publicId: z.string().uuid(),
  savedAt: z.string().datetime(),
  post: postSchema.nullable(),
  event: eventSchema.nullable(),
  group: groupSchema.nullable(),
  organization: publicOrganizationProfileSchema.nullable(),
  campaign: promoCampaignSchema.nullable(),
  showcaseItem: showcaseItemSummarySchema.nullable().optional(),
});

export const savedItemsResponseSchema = z.object({
  items: z.array(savedItemSchema),
  nextCursor: z.string().nullable(),
});

export const savedStatusResponseSchema = z.object({
  saved: z.boolean(),
});

export const savedStatusTargetSchema = z
  .object({
    entityType: savedEntityTypeSchema,
    publicId: z.string().uuid(),
  })
  .strict();

export const savedStatusBatchRequestSchema = z
  .object({
    items: z.array(savedStatusTargetSchema).min(1).max(100),
  })
  .strict();

export const savedStatusBatchResponseSchema = z.object({
  statuses: z.array(savedStatusTargetSchema.extend({ saved: z.boolean() })),
});

export const savedOkResponseSchema = z.object({
  ok: z.literal(true),
  saved: z.boolean(),
});

export const savedLookupQuerySchema = z.object({
  entityType: savedEntityTypeSchema,
  publicId: z.string().uuid(),
});

export type SavedEntityType = z.infer<typeof savedEntityTypeSchema>;
export type SavedItemsQuery = z.infer<typeof savedItemsQuerySchema>;
export type SaveItemRequest = z.infer<typeof saveItemRequestSchema>;
export type SavedItem = z.infer<typeof savedItemSchema>;
export type SavedStatusTarget = z.infer<typeof savedStatusTargetSchema>;
export type SavedStatusBatchRequest = z.infer<typeof savedStatusBatchRequestSchema>;
