import { describe, expect, it } from 'vitest';
import { hubLastmod } from './hub-lastmod';

describe('hubLastmod', () => {
  it('returns the newest timestamp among the entries the hub lists', () => {
    expect(
      hubLastmod([
        { updatedAt: '2026-10-05T14:57:32.670Z' },
        { updatedAt: '2026-11-01T08:56:22.728Z' },
        { updatedAt: '2026-10-20T09:00:00.000Z' },
      ]),
    ).toBe('2026-11-01T08:56:22.728Z');
  });

  it('omits lastmod for an empty hub instead of inventing a date', () => {
    expect(hubLastmod([])).toBeNull();
  });

  it('handles a single entry', () => {
    expect(hubLastmod([{ updatedAt: '2026-11-03T12:00:00.000Z' }])).toBe(
      '2026-11-03T12:00:00.000Z',
    );
  });

  it('does not depend on the order the entries arrive in', () => {
    const entries = [
      { updatedAt: '2026-10-20T09:00:00.000Z' },
      { updatedAt: '2026-11-01T08:56:22.728Z' },
      { updatedAt: '2026-10-05T14:57:32.670Z' },
    ];
    expect(hubLastmod(entries)).toBe(hubLastmod([...entries].reverse()));
  });
});
