import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { LocationSettingsPage } from '../../../features/settings/settings-pages';
import { requireAuth } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Konum',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function TrLocationSettingsPage() {
  const user = await requireAuth('tr', authPath('tr', 'locationSettings'));
  const messages = getMessages('tr');

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'locationSettings')}
        active="settings"
        user={user}
      >
        <LocationSettingsPage locale="tr" messages={messages} initialLocation={user.location} />
      </AuthenticatedAppShell>
    </>
  );
}
