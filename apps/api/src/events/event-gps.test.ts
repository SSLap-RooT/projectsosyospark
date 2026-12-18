import { describe, it, expect } from 'vitest';
import type { EventRow } from './events.repository.js';
import { GpsVisits, eligible } from './event-gps.js';
const now = Date.UTC(2026, 11, 17, 15);
const config = { latitude: 40.65, longitude: 35.81, radius: 50, mode: 'gps_qr' } as const;
const event = {
  id: 'venue-event',
  gpsAttendance: config,
  status: 'published',
  viewerParticipationStatus: 'confirmed',
  viewerParticipationPublicId: 'registered',
  startsAt: new Date(now),
  endsAt: new Date(now + 3600000),
} as EventRow;
const start = { action: 'start', consent: true, config } as const;
function setup() {
  const visits = new GpsVisits();
  const { revision } = visits.process(event, 'uid', 'session', start, now);
  function sample(
    offset: number,
    patch: Partial<{
      latitude: number;
      accuracy: number;
      at: number;
      speed: number;
      mocked: boolean;
    }> = {},
  ) {
    return visits.process(
      event,
      'uid',
      'session',
      {
        action: 'sample',
        latitude: 40.65,
        longitude: 35.81,
        mocked: false,
        speed: null,
        accuracy: 12,
        at: now + offset,
        revision,
        ...patch,
      },
      now + offset,
    );
  }
  return { visits, revision, sample };
}
describe('event-only GPS consent', () => {
  it('requires current admission and the exact consent window', () => {
    expect(eligible(event, now - 900000)).toBe(true);
    expect(eligible(event, now - 900001)).toBe(false);
    expect(eligible(event, now + 3600000)).toBe(false);
    expect(eligible({ ...event, viewerParticipationStatus: 'waitlisted' }, now)).toBe(false);
    expect(eligible({ ...event, status: 'cancelled' }, now)).toBe(false);
    expect(eligible({ ...event, viewerVerifiedAt: new Date() }, now)).toBe(false);
    expect(() =>
      new GpsVisits().process(
        event,
        'uid',
        'session',
        { ...start, config: { ...config, radius: 250 } },
        now,
      ),
    ).toThrow();
  });
  it.each([
    { latitude: 40.652 },
    { accuracy: 31 },
    { accuracy: 0 },
    { speed: 6 },
    { at: now - 46000 },
  ])('requires ten uninterrupted minutes after %j', (patch) => {
    const { sample } = setup();
    sample(0);
    expect(sample(60000).seconds).toBe(60);
    expect(sample(120000, patch).seconds).toBe(0);
    expect(sample(180000).seconds).toBe(0);
  });
  it('rejects simulated fixes and discards the grant', () => {
    const { sample } = setup();
    expect(() => sample(0, { mocked: true })).toThrow();
    expect(() => sample(60000)).toThrow();
  });
  it('binds the second proof to the same event, device session, registration and fresh GPS', () => {
    const { sample, visits, revision } = setup();
    for (let i = 0; i < 10; i++) expect(sample(i * 60000).state).toBe('waiting');
    expect(sample(600000).state).toBe('qr');
    const time = now + 600001;
    expect(visits.ready(event, 'uid', 'session', time)).toBe(true);
    expect(visits.ready(event, 'uid', 'other', time)).toBe(false);
    expect(visits.ready({ ...event, id: 'other' }, 'uid', 'session', time)).toBe(false);
    expect(
      visits.ready({ ...event, viewerParticipationPublicId: 'other' }, 'uid', 'session', time),
    ).toBe(false);
    expect(visits.ready(event, 'uid', 'session', time + 150000)).toBe(false);
    visits.stop('uid', 'session', revision);
    expect(visits.ready(event, 'uid', 'session', time)).toBe(false);
  });
  it('expires progress after an interrupted location stream', () => {
    const { sample, visits } = setup();
    sample(0);
    visits.prune(now + 150000);
    expect(() => sample(151000)).toThrow();
  });
});
