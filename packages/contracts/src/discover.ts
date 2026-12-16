import { z } from 'zod';
import { promoCampaignSchema } from './campaigns.js';
import { eventSchema } from './events.js';
import { groupSchema } from './groups.js';
import { publicOrganizationProfileSchema } from './organizations.js';
import { discoveredPersonSchema } from './social.js';

export const cityDiscoverCategorySchema = z.enum([
  'all',
  'people',
  'events',
  'groups',
  'businesses',
  'campaigns',
]);

export const cityDiscoverQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  q: z.string().trim().min(2).max(80).optional(),
  when: z.enum(['active', 'today', 'weekend', 'available', 'plan']).optional(),
  category: cityDiscoverCategorySchema.default('all'),
  limit: z.coerce.number().int().min(1).max(30).default(12),
});

export const cityDiscoverResponseSchema = z.object({
  provinceSlug: z.string().optional(),
  announcement: z
    .object({
      title: z.string(),
      organization: z.string(),
      slug: z.string(),
      publishedAt: z.string(),
    })
    .nullish(),
  planTicketId: z.string().uuid().nullish(),
  invitation: z
    .string()
    .regex(/^\/(etkinlikler|gruplar)\/[a-z0-9_-]+$/i)
    .nullish(),
  nextCursor: z.string().nullish(),
  provinceName: z.string(),
  districtName: z.string(),
  people: z.array(discoveredPersonSchema),
  events: z.array(eventSchema),
  groups: z.array(groupSchema),
  businesses: z.array(publicOrganizationProfileSchema),
  campaigns: z.array(promoCampaignSchema),
});

export type CityDiscoverCategory = z.infer<typeof cityDiscoverCategorySchema>;
export type CityDiscoverQuery = z.infer<typeof cityDiscoverQuerySchema>;
export type CityDiscoverResponse = z.infer<typeof cityDiscoverResponseSchema>;

export const planPreferenceSchema = z
  .object({
    topic: z.string().trim().max(60),
    weekday: z.number().int().min(0).max(7),
    period: z.enum(['all', 'morning', 'afternoon', 'evening']),
    notify: z.boolean(),
  })
  .strict();
export const planUpdateSchema = z.union([
  planPreferenceSchema,
  z.object({ series: z.string().min(1).max(200).nullable() }).strict(),
]);
export type PlanPreference = z.infer<typeof planPreferenceSchema>;
export type PlanUpdate = z.infer<typeof planUpdateSchema>;
export const planSettingsSchema = planPreferenceSchema.extend({ series: z.string().nullable() });
