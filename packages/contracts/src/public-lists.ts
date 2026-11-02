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
    /** Province slug. Set by a city hub so the same query serves a city page. */
    province: z.string().max(80).optional(),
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

/**
 * A province that actually holds public content. Only these get a hub page, so
 * the city set cannot fill up with empty doorway pages.
 */
export const publicCitySchema = z.object({
  slug: z.string(),
  name: z.string(),
  counts: z.object({
    events: z.number().int(),
    groups: z.number().int(),
    organizations: z.number().int(),
    campaigns: z.number().int(),
    posts: z.number().int(),
  }),
  total: z.number().int(),
});

export const publicCityListResponseSchema = z.object({
  cities: z.array(publicCitySchema),
});

export const publicCityResponseSchema = z.object({
  city: publicCitySchema,
});

export type PublicCity = z.infer<typeof publicCitySchema>;
export type PublicCityListResponse = z.infer<typeof publicCityListResponseSchema>;
export type PublicCityResponse = z.infer<typeof publicCityResponseSchema>;

export type PublicListEntry = z.infer<typeof publicListEntrySchema>;
export type PublicListQuery = z.infer<typeof publicListQuerySchema>;
export type PublicListResponse = z.infer<typeof publicEventListResponseSchema>;
