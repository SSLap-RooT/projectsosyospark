import { redirect } from 'next/navigation';
import { buildDistrictPath, type Locale } from '../locale';
import { operatorPathForMemberRoute } from '../operator/operator-routes';
import { postLoginPath } from './account-kind';
import { authPath, sanitizeReturnUrl } from './routes';
import { fetchSession, type SessionUser } from './session';

function redirectOperatorOrHome(user: SessionUser, locale: Locale, returnPath: string): never {
  if (user.accountKind === 'business' || user.accountKind === 'institution') {
    redirect(
      operatorPathForMemberRoute(locale, user.accountKind, returnPath) ??
        postLoginPath(user, locale),
    );
  }
  redirect(postLoginPath(user, locale));
}

/**
 * Require an authenticated session. Redirects to locale login with a safe returnUrl.
 */
export async function requireAuth(locale: Locale, returnPath: string): Promise<SessionUser> {
  const session = await fetchSession();
  if (!session.authenticated) {
    const safeReturn = sanitizeReturnUrl(returnPath, authPath(locale, 'profile'));
    const loginUrl = `${authPath(locale, 'login')}?returnUrl=${encodeURIComponent(safeReturn)}`;
    redirect(loginUrl);
  }
  return session.user;
}

export async function requireMember(locale: Locale, returnPath: string): Promise<SessionUser> {
  const user = await requireAuth(locale, returnPath);
  if (user.accountKind !== 'member') {
    redirectOperatorOrHome(user, locale, returnPath);
  }
  return user;
}

export async function requireAccountKind(
  locale: Locale,
  returnPath: string,
  kind: 'business' | 'institution',
): Promise<SessionUser> {
  const user = await requireAuth(locale, returnPath);
  if (user.accountKind !== kind) {
    redirect(postLoginPath(user, locale));
  }
  return user;
}

/**
 * Redirect authenticated users away from public auth pages.
 */
export async function redirectIfAuthenticated(locale: Locale): Promise<void> {
  const session = await fetchSession();
  if (!session.authenticated) {
    return;
  }

  redirect(postLoginPath(session.user, locale));
}

export async function requireMemberOnboarding(
  locale: Locale,
  returnPath: string,
): Promise<SessionUser> {
  const user = await requireAuth(locale, returnPath);
  if (user.accountKind !== 'member') {
    redirectOperatorOrHome(user, locale, returnPath);
  }
  if (user.hasLocation && user.location) {
    redirect(buildDistrictPath(locale, user.location.provinceSlug, user.location.districtSlug));
  }
  return user;
}
