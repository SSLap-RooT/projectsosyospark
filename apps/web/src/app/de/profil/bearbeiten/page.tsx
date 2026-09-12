import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { AccountSettingsPage } from '../../../../features/settings/settings-pages';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profil bearbeiten',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function DeProfileEditPage() {
  const user = await requireAuth('de', authPath('de', 'profileEdit'));
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'profileEdit')}
        active="profile"
      >
        <AccountSettingsPage locale="de" messages={messages} user={user} />
      </AuthenticatedAppShell>
    </>
  );
}
