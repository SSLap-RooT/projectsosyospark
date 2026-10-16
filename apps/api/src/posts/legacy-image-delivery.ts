/** Only ordinary display images, never private documents/proofs or video originals. */
export function legacyImageOptions(key: string): { maxEdge: number; quality: number } | null {
  if (!/\.(?:jpe?g|png)$/i.test(key)) return null;
  const prefix = key.split('/')[0];
  if (prefix === 'avatars') return { maxEdge: 512, quality: 78 };
  if (prefix === 'covers') return { maxEdge: 1920, quality: 80 };
  if (
    ![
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
    ].includes(prefix ?? '')
  ) {
    return null;
  }
  return { maxEdge: 2048, quality: 80 };
}

/**
 * Process-local derivatives of immutable storage keys, not an HTTP/session cache.
 * Callers must perform their usual authorization/database checks before storage access.
 * No originals, database rows or storage objects are changed by a read.
 */
export class LegacyImageDeliveryCache {
  private readonly entries = new Map<string, { buffer: Buffer; expiresAt: number }>();
  private readonly pending = new Map<string, Promise<Buffer>>();
  private bytes = 0;
  private active = 0;

  constructor(
    private readonly limits = {
      bytes: 32 * 1024 * 1024,
      entries: 512,
      concurrent: 2,
      ttlMs: 300_000,
    },
    private readonly now = Date.now,
  ) {}

  /** Under overload, leave streaming delivery to the caller rather than queue unbounded work. */
  getOrCreate(key: string, create: () => Promise<Buffer>): Promise<Buffer> | undefined {
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > this.now()) {
      this.entries.delete(key);
      this.entries.set(key, cached);
      return Promise.resolve(cached.buffer);
    }
    if (cached) this.remove(key);
    const existing = this.pending.get(key);
    if (existing) return existing;
    if (this.active >= this.limits.concurrent) return undefined;
    this.active += 1;

    const request = Promise.resolve()
      .then(create)
      .then((buffer) => {
        // A replacement/deletion must not repopulate the cache with a late result.
        if (this.pending.get(key) !== request || buffer.length > this.limits.bytes) return buffer;
        for (const [entryKey, entry] of this.entries) {
          if (entry.expiresAt <= this.now()) this.remove(entryKey);
        }
        while (
          this.entries.size > 0 &&
          (this.bytes + buffer.length > this.limits.bytes ||
            this.entries.size >= this.limits.entries)
        ) {
          this.remove(this.entries.keys().next().value!);
        }
        this.entries.set(key, { buffer, expiresAt: this.now() + this.limits.ttlMs });
        this.bytes += buffer.length;
        return buffer;
      })
      .finally(() => {
        this.active -= 1;
        if (this.pending.get(key) === request) this.pending.delete(key);
      });
    this.pending.set(key, request);
    return request;
  }

  invalidate(key: string): void {
    this.remove(key);
    this.pending.delete(key);
  }

  private remove(key: string): void {
    const entry = this.entries.get(key);
    if (entry) this.bytes -= entry.buffer.length;
    this.entries.delete(key);
  }
}
