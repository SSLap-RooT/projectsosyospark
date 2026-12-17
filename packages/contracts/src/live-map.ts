import { openingHoursSchema } from './business-profile.js';
import { z } from 'zod';
export const mapPointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type MapPoint = z.infer<typeof mapPointSchema>;
export const mapCategories = [
  'cafe',
  'food',
  'sport',
  'culture',
  'games',
  'outdoor',
  'other',
] as const;
export const mapIcons = [
  'pin',
  'cafe',
  'food',
  'sport',
  'culture',
  'games',
  'outdoor',
  'shop',
  'beauty',
  'hotel',
  'music',
] as const;
export const mapIconLabels: Record<(typeof mapIcons)[number], string> = {
  pin: '📍 Varsayılan',
  cafe: '☕ Kafe',
  food: '🍽️ Restoran',
  sport: '⚽ Spor',
  culture: '🎭 Kültür',
  games: '🎮 Oyun',
  outdoor: '🌳 Açık hava',
  shop: '🛍️ Mağaza',
  beauty: '✂️ Kuaför',
  hotel: '🏨 Konaklama',
  music: '🎵 Müzik',
};
export const mapActivities = ['coffee', 'walk', 'game', 'food', 'talk', 'event'] as const;
const activity = z.enum(mapActivities);
const venue = mapPointSchema.extend({
  category: z.enum(mapCategories),
});
const uuid = z.string().uuid();
export const businessPointSchema = z
  .object({
    latitude: z.number().min(35).max(43),
    longitude: z.number().min(25).max(46),
    confirmed: z.literal(true),
  })
  .strict();
export function parseBusinessCoordinates(value: string): MapPoint | null {
  if (value.length > 80 || !/^\s*\d{2}(?:\.\d+)?\s*,\s*\d{2}(?:\.\d+)?\s*$/.test(value))
    return null;
  const [latitude, longitude] = value.split(',').map(Number);
  const parsed = businessPointSchema.safeParse({ latitude, longitude, confirmed: true });
  return parsed.success
    ? { latitude: parsed.data.latitude, longitude: parsed.data.longitude }
    : null;
}
export const businessReviewSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approved') }).strict(),
  z.object({ decision: z.literal('rejected'), reason: z.string().trim().min(3).max(400) }).strict(),
]);
export const businessQueueSchema = z.array(
  z.object({
    id: uuid,
    name: z.string(),
    address: z.string().nullable(),
    province: z.string(),
    district: z.string(),
    current: venue.nullable(),
    proposed: venue.nullable(),
    requestedAt: z.string(),
  }),
);
export const mapVenueInputSchema = z.union([
  venue.extend({ profile: uuid, confirmed: z.literal(true) }).strict(),
  z.object({ profile: uuid, icon: z.enum(mapIcons) }).strict(),
  z.object({ profile: uuid, remove: z.literal(true) }).strict(),
]);
export const mapVenueEditorSchema = z.object({
  icon: z.enum(mapIcons).optional(),
  profile: uuid,
  name: z.string(),
  address: z.string().nullable(),
  center: mapPointSchema.nullable(),
  pin: venue.nullable(),
  change: z
    .object({
      status: z.enum(['pending', 'rejected']),
      proposed: venue.nullable(),
      reason: z.string().nullable(),
    })
    .nullable()
    .optional(),
  reviewed: z.boolean().optional(),
});
const friend = z.object({
  id: uuid,
  name: z.string(),
  username: z.string(),
  avatar: z.string().nullable(),
});
export const mapSettingsSchema = z.object({
  showFriends: z.boolean(),
  shareUntil: z.number().nullable(),
  count: z.boolean(),
  showName: z.boolean().optional(),
  background: z.boolean(),
  excluded: z.array(uuid),
  available: activity.nullable(),
  availableUntil: z.number().nullable(),
  revision: uuid.nullable(),
  otherDevice: z.boolean(),
  friends: z.array(friend),
});
export const mapConsentSchema = z
  .object({
    showFriends: z.boolean(),
    share: z.enum(['off', 'hour', 'today', 'always']),
    count: z.boolean(),
    showName: z.boolean().optional(),
    background: z.boolean(),
    excluded: z.array(uuid).max(5000),
    available: activity.nullable(),
    countVersion: z.literal(2).optional(),
    consent: z.literal(true),
  })
  .strict()
  .refine((v) => v.share !== 'off' || !v.available)
  .refine((v) => !v.showName || (v.count && v.countVersion === 2));
export const mapSampleSchema = mapPointSchema
  .extend({
    revision: uuid,
    accuracy: z.number().min(0).max(20000),
    at: z.number().int().positive(),
    speed: z.number().finite().nullable(),
    mocked: z.boolean(),
  })
  .strict();
export const mapEventSchema = z.object({
  slug: z.string(),
  title: z.string(),
  start: z.number(),
  left: z.number().int().nonnegative(),
  until: z.number(),
  instant: z.boolean(),
  recommended: z.boolean(),
  point: mapPointSchema.nullable(),
  place: z.string().nullable(),
  profile: uuid.nullable(),
});
export const mapPlaceSchema = venue.extend({
  icon: z.enum(mapIcons).optional(),
  memberCount: z.number().int().nonnegative().optional(),
  names: z.array(z.string()).optional(),
  profile: uuid,
  name: z.string(),
  slug: z.string(),
  address: z.string().nullable(),
  district: z.string(),
  openingHours: openingHoursSchema.nullable().catch(null),
  saved: z.boolean(),
  band: z.union([z.literal(5), z.literal(10), z.literal(20), z.literal(50)]).nullable(),
  campaigns: z.array(z.object({ id: uuid, title: z.string(), benefit: z.string() })),
  hours: z.array(z.number().int().min(0).max(23)),
});
export const mapFriendSchema = friend.extend({
  point: mapPointSchema,
  at: z.number(),
  expires: z.number(),
  available: activity.nullable(),
  availableUntil: z.number().nullable(),
});
export const liveMapSchema = z.object({
  at: z.number(),
  center: mapPointSchema.nullable(),
  places: z.array(mapPlaceSchema),
  events: z.array(mapEventSchema),
  friends: z.array(mapFriendSchema),
  showFriends: z.boolean(),
});
export type LiveMap = z.infer<typeof liveMapSchema>;
export type MapPlace = z.infer<typeof mapPlaceSchema>;
export type MapFriend = z.infer<typeof mapFriendSchema>;
export type MapEvent = z.infer<typeof mapEventSchema>;
export type MapSettings = z.infer<typeof mapSettingsSchema>;
export type MapConsent = z.infer<typeof mapConsentSchema>;
export type MapSample = z.infer<typeof mapSampleSchema>;
export type MapVenueInput = z.infer<typeof mapVenueInputSchema>;
export type MapVenueEditor = z.infer<typeof mapVenueEditorSchema>;

export function mapMeters(a: MapPoint, b: MapPoint) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.latitude - b.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((a.longitude - b.longitude) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function mapOpen(p: Pick<MapPlace, 'openingHours'>, time: number) {
  const local = new Date(time + 3 * 3600000);
  const weekday = local.getUTCDay() || 7;
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const parse = (text: string | null) =>
    text && /^([01]\d|2[0-3]):[0-5]\d$/.test(text)
      ? Number(text.slice(0, 2)) * 60 + Number(text.slice(3))
      : null;
  function window(day: number) {
    const row = p.openingHours?.days.find((d) => d.weekday === day);
    if (!row) return null;
    if (row.closed) return false;
    const start = parse(row.open),
      end = parse(row.close);
    return start === null || end === null ? null : { start, end };
  }
  const previous = window(weekday === 1 ? 7 : weekday - 1);
  if (previous && previous.end < previous.start && minute < previous.end) return true;
  const today = window(weekday);
  if (!today) return today;
  return (
    today.start === today.end ||
    (minute >= today.start && (today.start > today.end || minute < today.end))
  );
}
// Minimize the longest trip first, then the average. Only public venues are proposed.
export function mapMeetScore(place: MapPoint, points: MapPoint[]) {
  const distances = points.map((point) => mapMeters(place, point));
  return (
    Math.max(0, ...distances) +
    (distances.reduce((a, b) => a + b, 0) / Math.max(1, points.length)) * 0.1
  );
}
