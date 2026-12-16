import { describe, expect, it } from 'vitest';
import { advance, band, eventPoint, lifetime, qualified, type Presence } from './map-presence.js';
const pin = { id: 'a', latitude: 40.9871, longitude: 29.0361, version: 'v1' };
const sample = {
  latitude: pin.latitude,
  longitude: pin.longitude,
  accuracy: 15,
  at: 0,
  mocked: false,
  speed: null,
  revision: 'v1',
};
describe('native map privacy and dwell', () => {
  it('uses fresh distinct server observations and a ten minute floor', () => {
    let p: Presence | null = null;
    for (let i = 0; i <= 10; i++) {
      const now = i * 60000;
      p = advance(p ?? undefined, { ...sample, at: now }, now, false, [pin]);
      expect(p?.point).toBeNull();
      expect(!!qualified(p!, now)).toBe(i === 10);
    }
    expect(qualified(p!, 600000 + lifetime)).toBeFalsy();
    expect(advance(p!, { ...sample, at: 840000 }, 840000, false, [pin])?.visit?.since).toBe(840000);
    expect(
      advance(p!, { ...sample, at: 660000 }, 660000, false, [{ ...pin, version: 'v2' }])?.visit
        ?.samples,
    ).toBe(1);
    expect(
      advance(p!, { ...sample, at: 660000, revision: 'v2' }, 660000, false, [pin])?.visit?.samples,
    ).toBe(1);
  });
  it('discards transit, stale, ambiguous, inaccurate, simulated and departed visits', () => {
    for (const fields of [
      { mocked: true },
      { accuracy: 26 },
      { speed: 3 },
      { at: 18000 },
      { at: -140000 },
      { latitude: 41 },
    ]) {
      expect(advance(undefined, { ...sample, ...fields }, 0, false, [pin])).toBeNull();
    }
    expect(advance(undefined, sample, 0, false, [pin, { ...pin, id: 'b' }])).toBeNull();
    const p = advance(undefined, sample, 0, true, []);
    expect(p?.point).toEqual({ latitude: 40.985, longitude: 29.035 });
    expect(p?.visit).toBeNull();
    expect(JSON.stringify(p)).not.toContain(String(sample.latitude));
  });
  it('suppresses small crowds and never extracts coordinates from arbitrary text', () => {
    expect([0, 1, 4, 5, 9, 10, 18, 20, 55].map(band)).toEqual([
      null,
      null,
      null,
      5,
      5,
      10,
      10,
      20,
      50,
    ]);
    expect(eventPoint('https://www.google.com/maps/search/?api=1&query=41.5,29')).toEqual({
      latitude: 41.5,
      longitude: 29,
    });
    expect(eventPoint('Kadıköy 41,29')).toBeNull();
    expect(eventPoint('https://example.com/?q=99,10')).toBeNull();
  });
});
