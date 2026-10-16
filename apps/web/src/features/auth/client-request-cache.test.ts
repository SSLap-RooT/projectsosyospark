import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('client request cache', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.resetModules();
  });

  it('reuses a schema-validated session value after a page/module reload', async () => {
    const firstModule = await import('./client-request-cache');
    const firstLoad = vi.fn().mockResolvedValue({ value: 'cached' });
    const parse = vi.fn((value: unknown) => {
      if (!value || typeof value !== 'object' || !('value' in value)) throw new Error('invalid');
      return value as { value: string };
    });

    await expect(
      firstModule.cachedRequest('feed:first:/', 30_000, firstLoad, { session: { parse } }),
    ).resolves.toEqual({ value: 'cached' });

    vi.resetModules();
    const reloadedModule = await import('./client-request-cache');
    const networkLoad = vi.fn().mockResolvedValue({ value: 'network' });

    await expect(
      reloadedModule.cachedRequest('feed:first:/', 30_000, networkLoad, { session: { parse } }),
    ).resolves.toEqual({ value: 'cached' });
    expect(networkLoad).not.toHaveBeenCalled();
    expect(parse).toHaveBeenCalledWith({ value: 'cached' });
  });

  it('rejects malformed persisted data and replaces it from the network', async () => {
    sessionStorage.setItem(
      'sosyospark:request-cache:stories:active',
      JSON.stringify({ value: { bad: true }, expiresAt: Date.now() + 30_000 }),
    );
    const cache = await import('./client-request-cache');
    const networkLoad = vi.fn().mockResolvedValue({ stories: [] });
    const parse = (value: unknown) => {
      if (!value || typeof value !== 'object' || !('stories' in value)) throw new Error('invalid');
      return value as { stories: unknown[] };
    };

    await expect(
      cache.cachedRequest('stories:active', 30_000, networkLoad, { session: { parse } }),
    ).resolves.toEqual({ stories: [] });
    expect(networkLoad).toHaveBeenCalledOnce();
  });

  it('clears both memory and session values on authentication changes', async () => {
    const cache = await import('./client-request-cache');
    const load = vi.fn().mockResolvedValue({ value: 'first' });
    const parse = (value: unknown) => value as { value: string };
    await cache.cachedRequest('feed:first:/', 30_000, load, { session: { parse } });

    cache.clearRequestCache();
    expect(sessionStorage.length).toBe(0);

    const secondLoad = vi.fn().mockResolvedValue({ value: 'second' });
    await expect(
      cache.cachedRequest('feed:first:/', 30_000, secondLoad, { session: { parse } }),
    ).resolves.toEqual({ value: 'second' });
    expect(secondLoad).toHaveBeenCalledOnce();
  });

  it('does not let an invalidated in-flight request overwrite newer data', async () => {
    const cache = await import('./client-request-cache');
    let finishOld!: (value: string) => void;
    const old = cache.cachedRequest(
      'stories:active',
      30_000,
      () =>
        new Promise<string>((resolve) => {
          finishOld = resolve;
        }),
      { session: { parse: String } },
    );
    cache.invalidateRequestCache('stories:');
    await cache.cachedRequest('stories:active', 30_000, async () => 'new', {
      session: { parse: String },
    });
    finishOld('old');
    await old;
    expect(await cache.cachedRequest('stories:active', 30_000, async () => 'unexpected')).toBe(
      'new',
    );
    expect(sessionStorage.getItem('sosyospark:request-cache:stories:active')).toContain('new');
  });
});
