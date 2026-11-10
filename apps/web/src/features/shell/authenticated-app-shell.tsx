import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import type { SessionUser } from '@sosyospark/contracts';
import { authPath } from '../auth/routes';
import { postLoginPath } from '../auth/account-kind';
import { operatorPathForMemberRoute } from '../operator/operator-routes';
import { requireMember } from '../auth/require-auth';
import type { Locale, Messages } from '../locale';
import { AppShell } from './app-shell';
import type { ShellNavKey } from './shell-nav';

export async function AuthenticatedAppShell({
  locale,
  messages,
  returnPath,
  active,
  rail,
  skipSurveyGate = false,
  children,
  user: providedUser,
}: {
  locale: Locale;
  messages: Messages;
  returnPath: string;
  active: ShellNavKey;
  /** Feed-style pages opt into the discovery rail. */
  rail?: boolean;
  skipSurveyGate?: boolean;
  /**
   * Optional on purpose. Without a body the shell falls through to `AppShell`'s
   * `feedUser` branch and renders the signed-in feed, which is what the homepage
   * does; every other signed-in page passes its own content.
   */
  children?: ReactNode;
  user?: SessionUser;
}) {
  const user = providedUser ?? (await requireMember(locale, returnPath));
  if (user.accountKind !== 'member') {
    if (user.accountKind === 'business' || user.accountKind === 'institution') {
      redirect(
        operatorPathForMemberRoute(locale, user.accountKind, returnPath) ??
          postLoginPath(user, locale),
      );
    }
    redirect(postLoginPath(user, locale));
  }
  if (!user.location) {
    redirect(authPath(locale, 'onboardingLocation'));
  }
  if (!skipSurveyGate && user.interestSurveyRequired && !user.interestSurveyCompleted) {
    redirect(authPath(locale, 'onboardingInterests'));
  }

  return (
    <AppShell
      locale={locale}
      messages={messages}
      province={user.location.provinceSlug}
      district={user.location.districtSlug}
      user={{
        displayName: user.profile.displayName,
        username: user.profile.username,
        avatarUrl: user.profile.avatarUrl,
      }}
      premium={user.premium}
      feedUser={user}
      active={active}
      isAdmin={user.platformRole !== 'standard_user'}
      {...(rail !== undefined ? { rail } : {})}
    >
      {!skipSurveyGate && !user.interestSurveyCompleted ? (
        <div className="ss-page" style={{ paddingBottom: 0 }}>
          <p className="ss-note">
            <Link href={authPath(locale, 'onboardingInterests')}>
              {locale === 'en'
                ? 'Create your social profile for better people discovery'
                : locale === 'de'
                  ? 'Erstelle dein Sozialprofil, um passendere Menschen zu entdecken'
                  : 'Sana daha uygun insanları keşfetmek için sosyal profilini oluştur'}
            </Link>
          </p>
        </div>
      ) : null}
      {children}
    </AppShell>
  );
}
