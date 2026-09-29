import type { ApiEnv } from '@sosyospark/config';
import type { Response } from 'express';

/** Production/staging: __Host- prefix (requires Secure, Path=/, no Domain). */
export const HOST_SESSION_COOKIE_NAME = '__Host-sosyospark_session';

/** Development HTTP fallback when Secure is off (__Host- requires Secure). */
export const DEV_SESSION_COOKIE_NAME = 'sosyospark_session';

export function sessionCookieName(secure: boolean): string {
  return secure ? HOST_SESSION_COOKIE_NAME : DEV_SESSION_COOKIE_NAME;
}

export function setSessionCookie(
  res: Response,
  token: string,
  env: Pick<ApiEnv, 'SESSION_COOKIE_SECURE' | 'SESSION_ABSOLUTE_TTL_SECONDS'>,
): void {
  const secure = env.SESSION_COOKIE_SECURE;
  const name = sessionCookieName(secure);
  res.cookie(name, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: env.SESSION_ABSOLUTE_TTL_SECONDS * 1000,
  });
}

export function clearSessionCookie(
  res: Response,
  env: Pick<ApiEnv, 'SESSION_COOKIE_SECURE'>,
): void {
  const secure = env.SESSION_COOKIE_SECURE;
  const name = sessionCookieName(secure);
  res.clearCookie(name, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
  });
  // Also clear the alternate name in case env flipped between restarts.
  const alternate = sessionCookieName(!secure);
  if (alternate !== name) {
    res.clearCookie(alternate, {
      httpOnly: true,
      secure: !secure,
      sameSite: 'lax',
      path: '/',
    });
  }
}

export function readSessionToken(
  cookies: Record<string, string | undefined> | undefined,
  secure: boolean,
): string | undefined {
  if (!cookies) {
    return undefined;
  }
  const primary = cookies[sessionCookieName(secure)];
  if (primary) {
    return primary;
  }
  // Yalnızca geliştirmede (Secure kapalıyken) eski alternatif çereze düş.
  // Production'da __Host- öneki olmayan bir çerez kabul edilmez; aksi halde
  // alt alan adından set edilebilen bir çerez oturum kaynağı olabilirdi.
  if (secure) {
    return undefined;
  }
  return cookies[sessionCookieName(true)];
}
