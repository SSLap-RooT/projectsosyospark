import { z } from 'zod';

/**
 * Anonymous list payloads. Deliberately flat and session-free: no join state, no
 * friendship, no unread counts — so a list page can be rendered for a crawler and
 * cached without ever reading a cookie. Each entry carries exactly what a card
 * needs and a slug that resolves to a 200 detail page.
 */
export const publicListEntrySchema = z.object({
  slug: z.string(),
  title: z.string(),
  meta: z.string().nullable(),
  imageUrl: z.string().nullable(),
  startsAt: z.string().datetime().nullable(),
});

export const publicListQuerySchema = z
  .object({
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(48).default(20),
  })
  .strict();

export const publicEventListResponseSchema = z.object({
  entries: z.array(publicListEntrySchema),
  nextCursor: z.string().nullable(),
});

export const publicGroupListResponseSchema = publicEventListResponseSchema;
export const publicOrganizationListResponseSchema = publicEventListResponseSchema;
export const publicCampaignListResponseSchema = publicEventListResponseSchema;
export const publicProfileListResponseSchema = publicEventListResponseSchema;

export type PublicListEntry = z.infer<typeof publicListEntrySchema>;
export type PublicListQuery = z.infer<typeof publicListQuerySchema>;
export type PublicListResponse = z.infer<typeof publicEventListResponseSchema>;
