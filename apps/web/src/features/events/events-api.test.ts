import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchEvents } from './events-api';

afterEach(() => vi.unstubAllGlobals());

describe('event timing requests', () => {
  it.each(['active', 'upcoming'] as const)(
    'sends the %s filter with no-store authenticated pagination',
    async (timing) => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ events: [], nextCursor: null }) });
      vi.stubGlobal('fetch', fetchMock);
      await fetchEvents({ timing, limit: 5, cursor: 'next-page' });
      const [target, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const request = new URL(target);
      expect(request.pathname).toBe('/api/v1/events');
      expect(Object.fromEntries(request.searchParams)).toEqual({
        timing,
        limit: '5',
        cursor: 'next-page',
      });
      expect(init).toMatchObject({ credentials: 'include', cache: 'no-store' });
    },
  );
});
