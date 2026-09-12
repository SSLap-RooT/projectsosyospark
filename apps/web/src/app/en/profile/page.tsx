import type { Metadata } from 'next';
import { ProfileView } from '../../../features/auth/profile-view';
import { requireAuth } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profile',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function EnProfilePage() {
  const user = await requireAuth('en', authPath('en', 'profile'));
  const messages = getMessages('en');

  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'profile')}
        active="profile"
        user={user}
      >
        <ProfileView locale="en" messages={messages} user={user} />
      </AuthenticatedAppShell>
    </>
  );
}
