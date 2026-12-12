// Generated from apps/web/src/features/saved/saved-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  savedItemsResponseSchema,
  savedOkResponseSchema,
  savedStatusBatchRequestSchema,
  savedStatusBatchResponseSchema,
  savedStatusResponseSchema,
  type SavedEntityType,
  type SavedItem,
  type SavedStatusTarget,
} from '@sosyospark/contracts';

async function json<T>(
  path: string,
  init: RequestInit | undefined,
  parse: (body: unknown) => T,
): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  if (!response.ok) {
    throw new Error('SAVED_REQUEST_FAILED');
  }
  return parse(await response.json());
}

export async function fetchSavedItems(type?: SavedEntityType, cursor?: string) {
  const params = new URLSearchParams({ limit: '20' });
  if (type) params.set('type', type);
  if (cursor) params.set('cursor', cursor);
  return json(`/api/v1/saved?${params.toString()}`, { method: 'GET' }, (body) =>
    savedItemsResponseSchema.parse(body),
  );
}

export async function fetchSavedStatus(entityType: SavedEntityType, publicId: string) {
  const params = new URLSearchParams({ entityType, publicId });
  return json(`/api/v1/saved/status?${params.toString()}`, { method: 'GET' }, (body) =>
    savedStatusResponseSchema.parse(body),
  );
}

export async function fetchSavedStatuses(items: SavedStatusTarget[]) {
  const body = savedStatusBatchRequestSchema.parse({ items });
  return json(
    '/api/v1/saved/status/batch',
    { method: 'POST', body: JSON.stringify(body) },
    (response) => savedStatusBatchResponseSchema.parse(response),
  );
}

export async function saveItem(entityType: SavedEntityType, publicId: string) {
  return json(
    '/api/v1/saved',
    { method: 'POST', body: JSON.stringify({ entityType, publicId }) },
    (body) => savedOkResponseSchema.parse(body),
  );
}

export async function unsaveItem(entityType: SavedEntityType, publicId: string) {
  return json(`/api/v1/saved/${entityType}/${publicId}`, { method: 'DELETE' }, (body) =>
    savedOkResponseSchema.parse(body),
  );
}

export type { SavedEntityType, SavedItem };
