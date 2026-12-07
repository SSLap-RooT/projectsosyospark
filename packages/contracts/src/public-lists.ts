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
    /** District slug, only meaningful together with `province`. Set by a district hub. */
    district: z.string().max(80).optional(),
    timing: z.literal('past').optional(),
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
    news: z.number().int().nonnegative().optional(),
  }),
  total: z.number().int(),
  /**
   * Newest `updated_at` among the province's public items, or null when nothing
   * is public. The sitemap uses it as `<lastmod>`; a null stays an omitted tag
   * rather than a fabricated date.
   */
  updatedAt: z.string().datetime().nullable(),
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

/**
 * A district that actually holds public content, nested under its province. The
 * same doorway rule as cities applies one level down: only districts with real
 * items get a hub page, so 973 districts cannot become 973 thin pages.
 */
export const publicDistrictSchema = z.object({
  slug: z.string(),
  name: z.string(),
  provinceSlug: z.string(),
  provinceName: z.string(),
  counts: z.object({
    events: z.number().int(),
    groups: z.number().int(),
    organizations: z.number().int(),
    campaigns: z.number().int(),
    posts: z.number().int(),
  }),
  total: z.number().int(),
  /** Same rule as the city hub: newest public item, or null when there is none. */
  updatedAt: z.string().datetime().nullable(),
});

export const publicDistrictListResponseSchema = z.object({
  districts: z.array(publicDistrictSchema),
});

export const publicDistrictResponseSchema = z.object({
  district: publicDistrictSchema,
});

export type PublicDistrict = z.infer<typeof publicDistrictSchema>;
export type PublicDistrictListResponse = z.infer<typeof publicDistrictListResponseSchema>;
export type PublicDistrictResponse = z.infer<typeof publicDistrictResponseSchema>;

export type PublicListEntry = z.infer<typeof publicListEntrySchema>;
export type PublicListQuery = z.infer<typeof publicListQuerySchema>;
export type PublicListResponse = z.infer<typeof publicEventListResponseSchema>;
