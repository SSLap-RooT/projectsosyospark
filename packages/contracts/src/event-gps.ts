import { z } from 'zod';
import { mapSampleSchema, parseBusinessCoordinates } from './live-map.js';

export const eventGpsSchema = z
  .object({
    mode: z.enum(['gps', 'gps_qr']),
    latitude: z.number().min(35).max(43),
    longitude: z.number().min(25).max(46),
    radius: z.union([z.literal(50), z.literal(100), z.literal(250)]),
  })
  .strict();
export type EventGps = z.infer<typeof eventGpsSchema>;
export const gpsRequestSchema = z.discriminatedUnion('action', [
  z
    .object({ action: z.literal('start'), consent: z.literal(true), config: eventGpsSchema })
    .strict(),
  z.object({ action: z.literal('stop'), revision: z.string().uuid() }).strict(),
  mapSampleSchema.extend({ action: z.literal('sample') }).strict(),
]);
export type GpsRequest = z.infer<typeof gpsRequestSchema>;
export const gpsProgressSchema = z.object({
  state: z.enum([
    'started',
    'waiting',
    'outside',
    'accuracy',
    'stale',
    'qr',
    'verified',
    'stopped',
  ]),
  seconds: z.number().int().min(0).max(600),
  revision: z.string().uuid(),
});
export type GpsProgress = z.infer<typeof gpsProgressSchema>;
export function gpsInputs(mode: string, coordinates: string, radius: string) {
  if (mode !== 'gps' && mode !== 'gps_qr') return null;
  const point = parseBusinessCoordinates(coordinates);
  const value = eventGpsSchema.safeParse({ ...point, mode, radius: Number(radius) });
  if (!value.success)
    throw new Error('Google Haritalar koordinatını enlem, boylam olarak girin ve yarıçap seçin.');
  return value.data;
}
export function gpsMapsUrl(config: EventGps) {
  return `https://www.google.com/maps/search/?api=1&query=${config.latitude},${config.longitude}`;
}
