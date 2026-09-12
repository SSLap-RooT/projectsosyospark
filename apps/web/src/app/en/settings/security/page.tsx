import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { SecuritySettingsPage } from '../../../../features/settings/settings-pages';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Security',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function EnSecurityPage() {
  const messages = getMessages('en');

  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'security')}
        active="settings"
      >
        <SecuritySettingsPage locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
