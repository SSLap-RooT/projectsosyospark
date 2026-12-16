import {
  mapMeetScore,
  mapOpen,
  mapConsentSchema,
  mapVenueInputSchema,
} from '@sosyospark/contracts';
describe('Canlı Harita', () => {
  it('supports overnight, unknown and 24 hour venues', () => {
    const night = {
      openingHours: {
        days: [
          { weekday: 1, closed: false, open: '20:00', close: '01:00' },
          { weekday: 2, closed: true, open: null, close: null },
          { weekday: 3, closed: false, open: '00:00', close: '00:00' },
        ],
      },
    };
    const monday = Date.parse('2026-12-14T00:00:00+03:00');
    expect(mapOpen(night, monday + 45 * 60000)).toBe(false);
    expect(mapOpen(night, monday + 1300 * 60000)).toBe(true);
    expect(mapOpen(night, monday + 1485 * 60000)).toBe(true);
    expect(mapOpen(night, monday + 1500 * 60000)).toBe(false);
    expect(mapOpen(night, monday + 3000 * 60000)).toBe(true);
    expect(mapOpen({ openingHours: null }, monday)).toBeNull();
  });
  it('suggests a shorter longest journey for the group', () => {
    const left = { latitude: 41, longitude: 29 },
      right = { latitude: 41, longitude: 29.08 };
    const both = [left, right];
    expect(mapMeetScore({ latitude: 41, longitude: 29.04 }, both)).toBeLessThan(
      mapMeetScore(left, both),
    );
  });
  it('requires explicit permissions, a visible availability and a confirmed public pin', () => {
    const base = {
      showFriends: true,
      share: 'off',
      background: false,
      count: true,
      excluded: [],
      available: null,
    };
    expect(mapConsentSchema.safeParse(base).success).toBe(false);
    expect(mapConsentSchema.safeParse({ ...base, consent: true }).success).toBe(true);
    expect(mapConsentSchema.safeParse({ ...base, consent: true, available: 'walk' }).success).toBe(
      false,
    );
    const pin = {
      profile: '69f641be-d238-4c3d-8adc-09a1a16a45dd',
      latitude: 41,
      longitude: 29,
      category: 'food',
    };
    expect(mapVenueInputSchema.safeParse(pin).success).toBe(false);
    expect(mapVenueInputSchema.safeParse({ ...pin, confirmed: true }).success).toBe(true);
  });
});
