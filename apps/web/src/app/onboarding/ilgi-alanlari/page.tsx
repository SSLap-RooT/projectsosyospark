import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { InterestSurveyPage } from '../../../features/survey/survey-pages';
import { authPath } from '../../../features/auth/routes';
import { requireMember } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Sosyal profilini oluştur',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('tr');
  const user = await requireMember('tr', authPath('tr', 'onboardingInterests'));
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'onboardingInterests')}
        active="settings"
        skipSurveyGate
        user={user}
      >
        <InterestSurveyPage locale="tr" required={user.interestSurveyRequired} />
      </AuthenticatedAppShell>
    </>
  );
}
