import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedRequest, clearRequestCache } from '../auth/client-request-cache';
import { deleteStory, fetchStories, likeStory } from './feed-api';

beforeEach(() => clearRequestCache());
afterEach(() => {
  clearRequestCache();
  vi.unstubAllGlobals();
});

async function seedStoryCaches() {
  for (const key of ['stories:active', 'story:session:one']) {
    await cachedRequest(key, 30_000, async () => 'old', { session: { parse: String } });
  }
}

async function expectFreshStoryCaches() {
  for (const key of ['stories:active', 'story:session:one']) {
    const load = vi.fn().mockResolvedValue('new');
    expect(await cachedRequest(key, 30_000, load, { session: { parse: String } })).toBe('new');
    expect(load).toHaveBeenCalledOnce();
  }
}

describe('story mutation cache invalidation', () => {
  it('cannot reopen a deleted story from memory or session storage', async () => {
    await seedStoryCaches();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }))));
    await deleteStory('one');
    await expectFreshStoryCaches();
  });

  it('does not restore stale like state when reopening a story', async () => {
    await seedStoryCaches();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ likeCount: 1, liked: true }))),
    );
    await likeStory('one');
    await expectFreshStoryCaches();
  });

  it('clears stale sessions when the user explicitly refreshes stories', async () => {
    await seedStoryCaches();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ stories: [] }))),
    );
    await fetchStories({ force: true });
    const load = vi.fn().mockResolvedValue('new');
    expect(
      await cachedRequest('story:session:one', 30_000, load, { session: { parse: String } }),
    ).toBe('new');
    expect(load).toHaveBeenCalledOnce();
  });
});
