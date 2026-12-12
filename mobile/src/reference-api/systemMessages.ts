// Generated from apps/web/src/features/messages/system-messages-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  systemMessageOkResponseSchema,
  systemMessageResponseSchema,
  systemMessagesResponseSchema,
  type SystemMessage,
} from '@sosyospark/contracts';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw new Error('SYSTEM_MESSAGE_REQUEST_FAILED');
  return (await response.json()) as T;
}

export async function fetchSystemMessages(archived = false, unread = false) {
  const params = `?archived=${archived}&unread=${unread}`;
  return systemMessagesResponseSchema.parse(await json(`/api/v1/system-messages${params}`));
}

export async function fetchSystemMessage(publicId: string): Promise<SystemMessage> {
  return systemMessageResponseSchema.parse(await json(`/api/v1/system-messages/${publicId}`))
    .message;
}

export async function markSystemMessageRead(publicId: string) {
  return systemMessageOkResponseSchema.parse(
    await json(`/api/v1/system-messages/${publicId}/read`, { method: 'POST' }),
  );
}

export async function archiveSystemMessage(publicId: string) {
  return systemMessageOkResponseSchema.parse(
    await json(`/api/v1/system-messages/${publicId}/archive`, { method: 'POST' }),
  );
}
