import { z } from 'zod';
import { districtSchema, provinceSchema } from './locations.js';

export const authDiscoveryQuerySchema = z.object({
  provinceId: z.string().uuid(),
  districtId: z.string().uuid().optional(),
});

// Deliberately smaller than the public detail DTO: no contacts, participants or permissions.
export const authDiscoveryEventSchema = z.object({
  slug: z.string(),
  title: z.string(),
  startsAt: z.string().datetime(),
  districtName: z.string().nullable(),
  venueName: z.string().nullable(),
  coverUrl: z.string().nullable(),
});

export const authDiscoveryResponseSchema = z.object({
  events: z.array(authDiscoveryEventSchema).max(2),
  expandedToProvince: z.boolean(),
});

export const resolveDiscoveryLocationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

export const discoveryLocationResponseSchema = z.object({
  province: provinceSchema.nullable(),
  district: districtSchema.nullable(),
});

export type AuthDiscoveryQuery = z.infer<typeof authDiscoveryQuerySchema>;
export type AuthDiscoveryEvent = z.infer<typeof authDiscoveryEventSchema>;
export type AuthDiscoveryResponse = z.infer<typeof authDiscoveryResponseSchema>;
