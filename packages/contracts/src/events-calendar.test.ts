import { describe, expect, it } from 'vitest';
import { eventCalendarAgendaQuerySchema } from './index.js';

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
    { ...range, limit: 101 },
  ])('rejects an invalid or unbounded agenda query: %j', (query) => {
    expect(eventCalendarAgendaQuerySchema.safeParse(query).success).toBe(false);
  });
});
