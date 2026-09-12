import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { InterestSurveyPage } from '../../../../features/survey/survey-pages';
import { authPath } from '../../../../features/auth/routes';
import { requireMember } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Sozialprofil erstellen',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('de');
  const user = await requireMember('de', authPath('de', 'onboardingInterests'));
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'onboardingInterests')}
        active="settings"
        skipSurveyGate
        user={user}
      >
        <InterestSurveyPage locale="de" required={user.interestSurveyRequired} />
      </AuthenticatedAppShell>
    </>
  );
}
