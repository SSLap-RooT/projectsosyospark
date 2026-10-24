import { describe, expect, it } from 'vitest';
import { eventCalendarAgendaQuerySchema, eventsCursorQuerySchema } from './index.js';

describe('event timing query', () => {
  it.each(['active', 'upcoming'] as const)('preserves the %s filter and pagination', (timing) => {
    expect(eventsCursorQuerySchema.parse({ timing, limit: '5', cursor: 'next-page' })).toEqual({
      timing,
      limit: 5,
      cursor: 'next-page',
    });
  });

  it('keeps the existing default query and rejects unsupported timing', () => {
    expect(eventsCursorQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(eventsCursorQuerySchema.safeParse({ timing: 'ended' }).success).toBe(false);
  });
});

describe('calendar agenda query', () => {
  const range = { from: '2000-05-01T00:00:00.000Z', to: '2000-05-02T00:00:00.000Z' };

  it('accepts past ranges and preserves the category and participation filters', () => {
    expect(
      eventCalendarAgendaQuerySchema.parse({ ...range, category: 'community', joined: 'true' }),
    ).toEqual({ ...range, category: 'community', joined: true, limit: 20 });
    expect(eventCalendarAgendaQuerySchema.parse({ ...range, joined: 'false' }).joined).toBe(false);
  });

  it.each([
    {},
    { from: range.from },
    { ...range, to: range.from },
    { from: range.to, to: range.from },
    { ...range, from: 'invalid' },
    { ...range, cursor: 'unsupported' },
    { ...range, timing: 'active' },
    { ...range, limit: 101 },
  ])('rejects an invalid or unbounded agenda query: %j', (query) => {
    expect(eventCalendarAgendaQuerySchema.safeParse(query).success).toBe(false);
  });
});
