import {
  mapMeters,
  mapPointSchema,
  type MapPoint,
  type MapSample,
  type MapPlace,
} from '@sosyospark/contracts';
export const lifetime = 185000;
export type Pin = MapPoint & { id: string; version: string };
export type Presence = {
  revision: string;
  at: number;
  point: MapPoint | null;
  visit: { id: string; version: string; since: number; samples: number } | null;
};
export function advance(
  previous: Presence | undefined,
  sample: MapSample,
  now: number,
  share: boolean,
  pins: Pin[],
): Presence | null {
  if (sample.mocked || sample.at < now - 90000 || sample.at > now + 15000 || sample.accuracy > 150)
    return null;

  const point = share
    ? {
        latitude: Math.round(sample.latitude * 200) / 200,
        longitude: Math.round(sample.longitude * 200) / 200,
      }
    : null;
  const candidates = pins.filter((pin) => mapMeters(pin, sample) <= 45 + sample.accuracy);
  const only = candidates.length === 1 ? candidates[0] : undefined;
  let visit: Presence['visit'] = null;
  if (
    only &&
    sample.accuracy <= 25 &&
    (sample.speed ?? 0) <= 1.5 &&
    mapMeters(only, sample) <= 30
  ) {
    const old =
      previous?.revision === sample.revision && now - previous.at < lifetime
        ? previous.visit
        : null;
    if (
      old?.id === only.id &&
      old.version === only.version &&
      previous &&
      now - previous.at < 20000
    )
      return previous;
    visit =
      old?.id === only.id && old.version === only.version
        ? { ...old, samples: old.samples + 1 }
        : { id: only.id, version: only.version, since: now, samples: 1 };
  }
  return point || visit ? { revision: sample.revision, at: now, point, visit } : null;
}
export function qualified(p: Presence, now: number) {
  return now - p.at < lifetime && p.visit && p.visit.samples >= 6 && p.at - p.visit.since >= 600000
    ? p.visit
    : null;
}
export function band(n: number): MapPlace['band'] {
  return n >= 50 ? 50 : n >= 20 ? 20 : n >= 10 ? 10 : n >= 5 ? 5 : null;
}
export function eventPoint(url: string | null) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const pair = (parsed.searchParams.get('query') ?? parsed.searchParams.get('q') ?? '').match(
      /^(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/,
    );
    if (!pair) return null;
    const result = mapPointSchema.safeParse({
      latitude: Number(pair[1]),
      longitude: Number(pair[2]),
    });
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
