import { describe, expect, it } from 'vitest';
import { createEventRequestSchema, eventLocalDay, isMemberEventStartAllowed } from './events.js';

describe('member event calendar in Turkey time', () => {
  it('changes day at midnight in Istanbul, independently of the server time zone', () => {
    expect(eventLocalDay(new Date('2026-10-07T20:59:59.999Z'))).toBe('2026-10-07');
    expect(eventLocalDay(new Date('2026-10-07T21:00:00.000Z'))).toBe('2026-10-08');
  });

  it.each([
    ['2026-10-07T20:59:59.999Z', false],
    ['2026-10-07T21:00:00.000Z', false],
    ['2026-10-07T21:00:00.001Z', true],
    ['2026-10-08T21:00:00.000Z', true],
    ['2026-10-10T20:59:59.999Z', true],
    ['2026-10-10T21:00:00.000Z', false],
    ['2099-05-01T10:00:00.000Z', false],
  ])('allows start %s: %s', (start, allowed) => {
    expect(isMemberEventStartAllowed(new Date(start), new Date('2026-10-07T21:00:00.000Z'))).toBe(
      allowed,
    );
  });
});

describe('instant meetup request limits', () => {
  it.each([1, 4, 5])('enforces the four-person capacity limit for capacity %i', (capacity) => {
    const result = createEventRequestSchema.safeParse({
      title: 'Evening meetup',
      description: 'A short walk and a conversation.',
      categorySlug: 'community',
      organizerType: 'user',
      scope: 'district',
      eventType: 'instant',
      durationMinutes: 60,
      hostingMode: 'no_venue',
      capacity,
    });
    expect(result.success).toBe(capacity <= 4);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({
          path: ['capacity'],
          message: 'EVENT_CAPACITY_MAX_FOUR',
        }),
      );
    }
  });
});
