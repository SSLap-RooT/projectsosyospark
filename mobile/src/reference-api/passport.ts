// Generated from apps/web/src/features/passport/passport-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  passportResponseSchema,
  updatePassportVisibilitySchema,
  passportShareStateSchema,
  type PassportVisibility,
} from '@sosyospark/contracts';

export async function fetchPassport(username?: string) {
  const response = await fetch(
    username ? `/api/v1/passport/users/${encodeURIComponent(username)}` : '/api/v1/passport/me',
    {
      credentials: 'include',
      cache: 'no-store',
    },
  );
  if (!response.ok)
    throw new Error('Pasaport görüntülenemiyor. Görünürlük veya erişim izni kısıtlı olabilir.');
  return passportResponseSchema.parse(await response.json());
}

export async function updatePassportShare(enabled: boolean) {
  const response = await fetch('/api/v1/passport/me/share', {
    method: 'PATCH',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) throw new Error('Paylaşım ayarı kaydedilemedi.');
  return passportShareStateSchema.parse(await response.json());
}

export async function updatePassportVisibility(visibility: PassportVisibility) {
  const response = await fetch('/api/v1/passport/me/visibility', {
    method: 'PATCH',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updatePassportVisibilitySchema.parse({ visibility })),
  });
  if (!response.ok) throw new Error('Görünürlük kaydedilemedi. Lütfen yeniden deneyin.');
  return updatePassportVisibilitySchema.parse(await response.json());
}
