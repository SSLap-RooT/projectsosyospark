import type { SavedEntityType, SavedStatusTarget } from '@sosyospark/contracts';
import { fetchSavedStatuses } from './saved-api';

const STATUS_MAX_AGE_MS = 30_000;
const MAX_BATCH_SIZE = 100;

type CachedStatus = { saved: boolean; expiresAt: number };
type PendingStatus = SavedStatusTarget & {
  resolve: (saved: boolean) => void;
  reject: (error: unknown) => void;
};

const cache = new Map<string, CachedStatus>();
const pending = new Map<string, PendingStatus[]>();
let flushScheduled = false;

function key(entityType: SavedEntityType, publicId: string): string {
  return `${entityType}:${publicId}`;
}

export function peekSavedStatus(
  entityType: SavedEntityType,
  publicId: string,
): boolean | undefined {
  const entry = cache.get(key(entityType, publicId));
  if (!entry || entry.expiresAt <= Date.now()) return undefined;
  return entry.saved;
}

export function loadSavedStatus(entityType: SavedEntityType, publicId: string): Promise<boolean> {
  const cached = peekSavedStatus(entityType, publicId);
  if (cached !== undefined) return Promise.resolve(cached);

  return new Promise<boolean>((resolve, reject) => {
    const statusKey = key(entityType, publicId);
    const waiters = pending.get(statusKey) ?? [];
    waiters.push({ entityType, publicId, resolve, reject });
    pending.set(statusKey, waiters);
    if (!flushScheduled) {
      flushScheduled = true;
      queueMicrotask(() => void flush());
    }
  });
}

export function setSavedStatus(
  entityType: SavedEntityType,
  publicId: string,
  saved: boolean,
): void {
  cache.set(key(entityType, publicId), {
    saved,
    expiresAt: Date.now() + STATUS_MAX_AGE_MS,
  });
}

async function flush(): Promise<void> {
  flushScheduled = false;
  const queued = Array.from(pending.entries());
  pending.clear();

  for (let offset = 0; offset < queued.length; offset += MAX_BATCH_SIZE) {
    const batch = queued.slice(offset, offset + MAX_BATCH_SIZE);
    try {
      const response = await fetchSavedStatuses(
        batch.map(([, waiters]) => ({
          entityType: waiters[0]!.entityType,
          publicId: waiters[0]!.publicId,
        })),
      );
      const statuses = new Map(
        response.statuses.map((status) => [key(status.entityType, status.publicId), status.saved]),
      );
      for (const [statusKey, waiters] of batch) {
        const saved = statuses.get(statusKey) ?? false;
        setSavedStatus(waiters[0]!.entityType, waiters[0]!.publicId, saved);
        for (const waiter of waiters) waiter.resolve(saved);
      }
    } catch (error) {
      for (const [, waiters] of batch) {
        for (const waiter of waiters) waiter.reject(error);
      }
    }
  }
}
