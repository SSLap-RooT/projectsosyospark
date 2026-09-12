'use client';

import {
  sessionResponseSchema,
  unauthenticatedSessionResponseSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import { cachedRequest, clearRequestCache, primeRequestCache } from './client-request-cache';

export type ClientSessionState =
  { authenticated: false } | { authenticated: true; user: SessionUser };

const SESSION_CACHE_KEY = 'auth:session';
const SESSION_MAX_AGE_MS = 10_000;

/**
 * Session lookup for client components that render below a server-guarded route
 * and still need viewer details (avatar, premium entitlements, org roles).
 */
export async function fetchClientSession(): Promise<ClientSessionState> {
  return cachedRequest(SESSION_CACHE_KEY, SESSION_MAX_AGE_MS, async () => {
    try {
      const response = await fetch('/api/v1/auth/session', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) return { authenticated: false };
      const json: unknown = await response.json();
      const authed = sessionResponseSchema.safeParse(json);
      if (authed.success) return authed.data;
      const unauthed = unauthenticatedSessionResponseSchema.safeParse(json);
      if (unauthed.success) return unauthed.data;
      return { authenticated: false };
    } catch {
      return { authenticated: false };
    }
  });
}

export function primeClientSession(user: SessionUser): void {
  primeRequestCache(SESSION_CACHE_KEY, { authenticated: true, user }, SESSION_MAX_AGE_MS);
}

export function clearClientSession(): void {
  clearRequestCache();
}
