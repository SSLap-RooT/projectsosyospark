import { z } from 'zod';

/**
 * Anonymous homepage payload. Minimal on purpose: title, place line and an
 * optional image. Everything viewer-dependent (friendship, join state,
 * unread counts) stays out because the homepage is cached and session-free.
 */
export const publicHomeItemSchema = z.object({
  slug: z.string(),
  title: z.string(),
  meta: z.string().nullable(),
  imageUrl: z.string().nullable(),
  startsAt: z.string().datetime().nullable(),
});

export const publicHomeCitySchema = z.object({
  provinceSlug: z.string(),
  provinceName: z.string(),
  total: z.number().int().nonnegative(),
});

export const publicHomeResponseSchema = z.object({
  events: z.array(publicHomeItemSchema),
  groups: z.array(publicHomeItemSchema),
  organizations: z.array(publicHomeItemSchema),
  campaigns: z.array(publicHomeItemSchema),
  cities: z.array(publicHomeCitySchema),
  totals: z.object({
    events: z.number().int().nonnegative(),
    groups: z.number().int().nonnegative(),
    organizations: z.number().int().nonnegative(),
    campaigns: z.number().int().nonnegative(),
    profiles: z.number().int().nonnegative(),
  }),
});

export type PublicHomeItem = z.infer<typeof publicHomeItemSchema>;
export type PublicHomeCity = z.infer<typeof publicHomeCitySchema>;
export type PublicHomeResponse = z.infer<typeof publicHomeResponseSchema>;
