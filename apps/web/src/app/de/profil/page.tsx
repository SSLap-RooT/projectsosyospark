import type { Metadata } from 'next';
import { ProfileView } from '../../../features/auth/profile-view';
import { requireAuth } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profil',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function DeProfilePage() {
  const user = await requireAuth('de', authPath('de', 'profile'));
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'profile')}
        active="profile"
        user={user}
      >
        <ProfileView locale="de" messages={messages} user={user} />
      </AuthenticatedAppShell>
    </>
  );
}
