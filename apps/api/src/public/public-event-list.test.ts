import { describe, expect, it, vi } from 'vitest';
import type { DatabaseClient } from '@sosyospark/database';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import type { BadgesService } from '../badges/badges.service.js';
import { PublicService } from './public.service.js';

function setup(rows: unknown[]) {
  const sql = vi.fn().mockResolvedValue(rows);
  const service = new PublicService(
    { sql } as unknown as DatabaseClient,
    {} as ObjectStorageService,
    { listForUser: vi.fn() } as unknown as BadgesService,
  );
  return { service, sql };
}

function lastQuery(sql: { mock: { calls: unknown[][] } }): string {
  return (sql.mock.calls[0]?.[0] as string[]).join(' ');
}

describe('public event list hub', () => {
  // The hub is presented as "Yaklaşan Etkinlikler". Discovery and the home page
  // already gate on `starts_at > now()`; the list hub did not, so finished
  // events kept appearing as upcoming with a live join button.
  it('lists only events that have not started yet', async () => {
    const { service, sql } = setup([]);
    await service.eventList({ limit: 20 });
    expect(lastQuery(sql)).toContain('e.starts_at > now()');
  });

  it('still limits the result to published events', async () => {
    const { service, sql } = setup([]);
    await service.eventList({ limit: 20 });
    expect(lastQuery(sql)).toContain("e.status = 'published'");
  });

  it('uses the past-event branch only when explicitly requested', async () => {
    const { service, sql } = setup([]);
    await service.eventList({ timing: 'past', limit: 20 });
    expect(lastQuery(sql)).toContain(
      "e.status in ('published', 'completed') and e.ends_at <= now()",
    );
    expect(sql.mock.calls[0]?.slice(1, 3)).toEqual([true, true]);
  });

  it('applies the city and district filters it is given', async () => {
    const { service, sql } = setup([]);
    await service.eventList({ limit: 20, province: 'mersin', district: 'akdeniz' });
    const query = lastQuery(sql);
    expect(query).toContain('pv.slug =');
    expect(query).toContain('d.slug =');
    expect(sql.mock.calls[0]).toContain('mersin');
    expect(sql.mock.calls[0]).toContain('akdeniz');
  });

  it('returns an honest empty page instead of inventing entries', async () => {
    const { service } = setup([]);
    expect(await service.eventList({ limit: 20 })).toEqual({ entries: [], nextCursor: null });
  });
});
