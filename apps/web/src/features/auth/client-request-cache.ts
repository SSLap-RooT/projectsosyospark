type CacheEntry<T> = {
  value?: T;
  expiresAt: number;
  pending?: Promise<T>;
};

const entries = new Map<string, CacheEntry<unknown>>();
let generation = 0;
const SESSION_PREFIX = 'sosyospark:request-cache:';

type CacheOptions<T> = {
  force?: boolean;
  session?: { parse: (value: unknown) => T };
};

export function cachedRequest<T>(
  key: string,
  maxAgeMs: number,
  load: () => Promise<T>,
  options: CacheOptions<T> = {},
): Promise<T> {
  const now = Date.now();
  const requestGeneration = generation;
  let current = entries.get(key) as CacheEntry<T> | undefined;
  if (!current && !options.force && options.session && typeof sessionStorage !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(`${SESSION_PREFIX}${key}`);
      if (stored) {
        const candidate = JSON.parse(stored) as { value?: unknown; expiresAt?: unknown };
        if (typeof candidate.expiresAt === 'number' && candidate.expiresAt > now) {
          current = {
            value: options.session.parse(candidate.value),
            expiresAt: candidate.expiresAt,
          };
          entries.set(key, current);
        } else {
          sessionStorage.removeItem(`${SESSION_PREFIX}${key}`);
        }
      }
    } catch {
      try {
        sessionStorage.removeItem(`${SESSION_PREFIX}${key}`);
      } catch {
        // Storage can also be unavailable while cleaning a malformed entry.
      }
    }
  }
  if (current?.pending) return current.pending;
  if (!options.force && current && current.value !== undefined && current.expiresAt > now) {
    return Promise.resolve(current.value);
  }

  const pending = load()
    .then((value) => {
      if (generation === requestGeneration && entries.get(key)?.pending === pending) {
        const expiresAt = Date.now() + maxAgeMs;
        entries.set(key, { value, expiresAt });
        if (options.session && typeof sessionStorage !== 'undefined') {
          try {
            sessionStorage.setItem(`${SESSION_PREFIX}${key}`, JSON.stringify({ value, expiresAt }));
          } catch {
            // Storage can be unavailable or full; the in-memory cache still works.
          }
        }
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
  removeSessionEntries(keyOrPrefix);
}

export function clearRequestCache(): void {
  generation += 1;
  entries.clear();
  removeSessionEntries('');
}

function removeSessionEntries(keyOrPrefix: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const storagePrefix = `${SESSION_PREFIX}${keyOrPrefix}`;
    const removals: string[] = [];
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(storagePrefix)) removals.push(key);
    }
    for (const key of removals) sessionStorage.removeItem(key);
  } catch {
    // The in-memory cache was still invalidated when storage is unavailable.
  }
}
