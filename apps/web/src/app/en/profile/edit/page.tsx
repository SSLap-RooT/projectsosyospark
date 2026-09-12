import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { AccountSettingsPage } from '../../../../features/settings/settings-pages';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Edit profile',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function EnProfileEditPage() {
  const user = await requireAuth('en', authPath('en', 'profileEdit'));
  const messages = getMessages('en');

  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'profileEdit')}
        active="profile"
      >
        <AccountSettingsPage locale="en" messages={messages} user={user} />
      </AuthenticatedAppShell>
    </>
  );
}
