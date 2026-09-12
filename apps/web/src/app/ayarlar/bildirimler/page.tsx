import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { requireAuth } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { NotificationSettingsPage } from '../../../features/settings/settings-pages';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bildirim ayarları',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function Page() {
  const user = await requireAuth('tr', authPath('tr', 'notificationSettings'));
  const messages = getMessages('tr');

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'notificationSettings')}
        active="settings"
        user={user}
      >
        <NotificationSettingsPage locale="tr" />
      </AuthenticatedAppShell>
    </>
  );
}
