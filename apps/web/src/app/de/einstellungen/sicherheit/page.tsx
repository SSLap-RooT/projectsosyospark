import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { SecuritySettingsPage } from '../../../../features/settings/settings-pages';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sicherheit',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function DeSecurityPage() {
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'security')}
        active="settings"
      >
        <SecuritySettingsPage locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
