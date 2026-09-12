import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchSavedStatuses } = vi.hoisted(() => ({
  fetchSavedStatuses: vi.fn(),
}));

vi.mock('./saved-api', () => ({ fetchSavedStatuses }));

describe('saved status store', () => {
  beforeEach(() => {
    vi.resetModules();
    fetchSavedStatuses.mockReset();
  });

  it('coalesces card lookups into one deduplicated batch request', async () => {
    const first = '11111111-1111-4111-8111-111111111111';
    const second = '22222222-2222-4222-8222-222222222222';
    fetchSavedStatuses.mockResolvedValue({
      statuses: [
        { entityType: 'post', publicId: first, saved: true },
        { entityType: 'event', publicId: second, saved: false },
      ],
    });
    const store = await import('./saved-status-store');

    await expect(
      Promise.all([
        store.loadSavedStatus('post', first),
        store.loadSavedStatus('post', first),
        store.loadSavedStatus('event', second),
      ]),
    ).resolves.toEqual([true, true, false]);
    expect(fetchSavedStatuses).toHaveBeenCalledTimes(1);
    expect(fetchSavedStatuses).toHaveBeenCalledWith([
      { entityType: 'post', publicId: first },
      { entityType: 'event', publicId: second },
    ]);
  });
});
