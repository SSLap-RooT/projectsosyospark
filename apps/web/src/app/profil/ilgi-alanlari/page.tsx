import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { InterestSettingsPage } from '../../../features/settings/settings-pages';
import { requireAuth } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';
import { getMessages } from '../../../features/locale';
import { HtmlLang } from '../../../features/locale/html-lang';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function Page() {
  await requireAuth('tr', authPath('tr', 'interestSettings'));
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'interestSettings')}
        active="profile"
      >
        <InterestSettingsPage locale="tr" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
