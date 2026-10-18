import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { InterestSettingsPage } from '../../../../features/settings/settings-pages';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { getMessages } from '../../../../features/locale';
import { HtmlLang } from '../../../../features/locale/html-lang';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function Page() {
  await requireAuth('en', authPath('en', 'interestSettings'));
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'interestSettings')}
        active="profile"
      >
        <InterestSettingsPage locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
