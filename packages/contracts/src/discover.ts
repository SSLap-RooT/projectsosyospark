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
  category: cityDiscoverCategorySchema.default('all'),
  limit: z.coerce.number().int().min(1).max(30).default(12),
});

export const cityDiscoverResponseSchema = z.object({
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
