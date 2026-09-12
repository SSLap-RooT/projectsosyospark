import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { InterestSurveyPage } from '../../../../features/survey/survey-pages';
import { authPath } from '../../../../features/auth/routes';
import { requireMember } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Create your social profile',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('en');
  const user = await requireMember('en', authPath('en', 'onboardingInterests'));
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'onboardingInterests')}
        active="settings"
        skipSurveyGate
        user={user}
      >
        <InterestSurveyPage locale="en" required={user.interestSurveyRequired} />
      </AuthenticatedAppShell>
    </>
  );
}
