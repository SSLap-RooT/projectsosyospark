import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { LanguageSettingsPage } from '../../../../features/settings/settings-pages';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sprache',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function Page() {
  const user = await requireAuth('de', authPath('de', 'languageSettings'));
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'languageSettings')}
        active="settings"
        user={user}
      >
        <LanguageSettingsPage locale="de" />
      </AuthenticatedAppShell>
    </>
  );
}
