import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { LocationSettingsPage } from '../../../../features/settings/settings-pages';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Standort',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function DeLocationSettingsPage() {
  const user = await requireAuth('de', authPath('de', 'locationSettings'));
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'locationSettings')}
        active="settings"
        user={user}
      >
        <LocationSettingsPage locale="de" messages={messages} initialLocation={user.location} />
      </AuthenticatedAppShell>
    </>
  );
}
