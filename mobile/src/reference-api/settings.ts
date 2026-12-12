// Generated from apps/web/src/features/settings/settings-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  notificationPreferencesResponseSchema,
  updateNotificationPreferencesRequestSchema,
  type NotificationPreferences,
} from '@sosyospark/contracts';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw new Error('SETTINGS_REQUEST_FAILED');
  return (await response.json()) as T;
}

export async function fetchNotificationPreferences(): Promise<NotificationPreferences> {
  return notificationPreferencesResponseSchema.parse(
    await json('/api/v1/notifications/preferences'),
  ).preferences;
}

export async function updateNotificationPreferences(
  input: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  const body = updateNotificationPreferencesRequestSchema.parse(input);
  return notificationPreferencesResponseSchema.parse(
    await json('/api/v1/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).preferences;
}
