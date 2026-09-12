type CacheEntry<T> = {
  value?: T;
  expiresAt: number;
  pending?: Promise<T>;
};

const entries = new Map<string, CacheEntry<unknown>>();
let generation = 0;

export function cachedRequest<T>(
  key: string,
  maxAgeMs: number,
  load: () => Promise<T>,
  options: { force?: boolean } = {},
): Promise<T> {
  const now = Date.now();
  const requestGeneration = generation;
  const current = entries.get(key) as CacheEntry<T> | undefined;
  if (current?.pending) return current.pending;
  if (!options.force && current && current.value !== undefined && current.expiresAt > now) {
    return Promise.resolve(current.value);
  }

  const pending = load()
    .then((value) => {
      if (generation === requestGeneration) {
        entries.set(key, { value, expiresAt: Date.now() + maxAgeMs });
      }
      return value;
    })
    .catch((error: unknown) => {
      if (entries.get(key)?.pending === pending) entries.delete(key);
      throw error;
    });
  entries.set(key, { ...(current ?? { expiresAt: 0 }), pending });
  return pending;
}

export function primeRequestCache<T>(key: string, value: T, maxAgeMs: number): void {
  entries.set(key, { value, expiresAt: Date.now() + maxAgeMs });
}

export function invalidateRequestCache(keyOrPrefix: string): void {
  for (const key of entries.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) entries.delete(key);
  }
}

export function clearRequestCache(): void {
  generation += 1;
  entries.clear();
}
