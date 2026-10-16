import { describe, expect, it, vi } from 'vitest';
import { LegacyImageDeliveryCache, legacyImageOptions } from './legacy-image-delivery.js';

describe('legacy display-image policy', () => {
  it('uses avatar-specific sizing and covers every display-image storage namespace', () => {
    expect(legacyImageOptions('avatars/user/old.JPG')).toEqual({ maxEdge: 512, quality: 78 });
    expect(legacyImageOptions('covers/user/old.png')?.maxEdge).toBe(1920);
    for (const prefix of [
      'posts',
      'stories',
      'events',
      'group-images',
      'organization-images',
      'organization-gallery',
      'organization-menu',
      'showcase',
      'ads',
      'promo-campaigns',
      'badges',
    ]) {
      expect(legacyImageOptions(`${prefix}/id/old.jpeg`)?.maxEdge).toBe(2048);
    }
  });

  it('never transforms private documents, proofs, unknown objects, videos or existing WebP', () => {
    for (const key of [
      'organization-documents/id/old.png',
      'payment-proofs/id/old.jpg',
      'unknown/old.jpg',
      'posts/id/video.mp4',
      'stories/id/video.mov',
      'avatars/id/current.webp',
    ])
      expect(legacyImageOptions(key)).toBeNull();
  });
});

describe('bounded legacy derivative cache', () => {
  const limits = { bytes: 6, entries: 2, concurrent: 2, ttlMs: 100 };

  it('deduplicates simultaneous reads and reuses the result without re-fetching storage', async () => {
    const cache = new LegacyImageDeliveryCache(limits);
    const create = vi.fn().mockResolvedValue(Buffer.from('one'));
    const first = cache.getOrCreate('a', create);
    expect(cache.getOrCreate('a', create)).toBe(first);
    await first;
    expect((await cache.getOrCreate('a', create))?.toString()).toBe('one');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('expires entries and evicts the least recently used entry at the byte/entry budget', async () => {
    let now = 0;
    const cache = new LegacyImageDeliveryCache(limits, () => now);
    const create = vi.fn().mockResolvedValue(Buffer.from('one'));
    await cache.getOrCreate('a', create);
    await cache.getOrCreate('b', create);
    await cache.getOrCreate('a', create);
    await cache.getOrCreate('c', create);
    await cache.getOrCreate('a', create);
    expect(create).toHaveBeenCalledTimes(3);
    await cache.getOrCreate('b', create);
    expect(create).toHaveBeenCalledTimes(4);
    now = 101;
    await cache.getOrCreate('b', create);
    expect(create).toHaveBeenCalledTimes(5);
  });

  it('does not retain an oversized derivative', async () => {
    const cache = new LegacyImageDeliveryCache(limits);
    const create = vi.fn().mockResolvedValue(Buffer.alloc(7));
    await cache.getOrCreate('a', create);
    await cache.getOrCreate('a', create);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('bounds concurrent conversions while still joining an already pending key', async () => {
    const cache = new LegacyImageDeliveryCache(limits);
    let finish!: (buffer: Buffer) => void;
    const pending = new Promise<Buffer>((resolve) => {
      finish = resolve;
    });
    const create = () => pending;
    const first = cache.getOrCreate('a', create);
    const second = cache.getOrCreate('b', create);
    expect(cache.getOrCreate('c', create)).toBeUndefined();
    expect(cache.getOrCreate('a', create)).toBe(first);
    finish(Buffer.from('one'));
    await Promise.all([first, second]);
    expect(await cache.getOrCreate('c', create)).toEqual(Buffer.from('one'));
  });

  it('retries failures and never repopulates an invalidated pending entry', async () => {
    const cache = new LegacyImageDeliveryCache(limits);
    await expect(
      cache.getOrCreate('a', () => Promise.reject(new Error('fixture'))),
    ).rejects.toThrow('fixture');
    let finish!: (buffer: Buffer) => void;
    const first = cache.getOrCreate(
      'a',
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await Promise.resolve();
    cache.invalidate('a');
    const create = vi.fn().mockResolvedValue(Buffer.from('new'));
    await cache.getOrCreate('a', create);
    finish(Buffer.from('old'));
    await first;
    expect((await cache.getOrCreate('a', create))?.toString()).toBe('new');
    expect(create).toHaveBeenCalledTimes(1);
    cache.invalidate('a');
    await cache.getOrCreate('a', create);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('does not free conversion capacity until invalidated work has actually finished', async () => {
    const cache = new LegacyImageDeliveryCache({ ...limits, concurrent: 1 });
    let finish!: (buffer: Buffer) => void;
    const pending = cache.getOrCreate(
      'a',
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await Promise.resolve();
    cache.invalidate('a');
    expect(cache.getOrCreate('b', async () => Buffer.from('new'))).toBeUndefined();
    finish(Buffer.from('old'));
    await pending;
    expect(await cache.getOrCreate('b', async () => Buffer.from('new'))).toEqual(
      Buffer.from('new'),
    );
  });
});
