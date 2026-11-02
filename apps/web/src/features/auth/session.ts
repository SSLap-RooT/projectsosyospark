import {
  sessionResponseSchema,
  unauthenticatedSessionResponseSchema,
  type SessionResponse,
  type SessionUser,
} from '@sosyospark/contracts';
import { loadWebEnv } from '@sosyospark/config';
import { headers } from 'next/headers';
import { cache } from 'react';

export type SessionState = { authenticated: false } | { authenticated: true; user: SessionUser };

function parseSessionJson(json: unknown): SessionState {
  const authed = sessionResponseSchema.safeParse(json);
  if (authed.success) {
    return authed.data;
  }
  const unauthed = unauthenticatedSessionResponseSchema.safeParse(json);
  if (unauthed.success) {
    return unauthed.data;
  }
  return { authenticated: false };
}

/**
 * Server-side session fetch. Forwards the incoming Cookie header to the API.
 */
export const fetchSession = cache(async (): Promise<SessionState> => {
  const env = loadWebEnv();
  const headerStore = await headers();
  const cookie = headerStore.get('cookie') ?? '';

  // No Cookie header at all means no session token can exist, so the API round
  // trip would only confirm what we already know. Crawlers and logged-out
  // visitors land here on every page view, so this is the common path.
  if (!cookie) {
    return { authenticated: false };
  }

  const url = `${env.API_INTERNAL_URL}/api/v1/auth/session`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return { authenticated: false };
    }

    const json: unknown = await response.json();
    return parseSessionJson(json);
  } catch {
    return { authenticated: false };
  }
});

export type { SessionResponse, SessionUser };
