import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { LocationSettingsPage } from '../../../../features/settings/settings-pages';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Location',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function EnLocationSettingsPage() {
  const user = await requireAuth('en', authPath('en', 'locationSettings'));
  const messages = getMessages('en');

  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'locationSettings')}
        active="settings"
        user={user}
      >
        <LocationSettingsPage locale="en" messages={messages} initialLocation={user.location} />
      </AuthenticatedAppShell>
    </>
  );
}
