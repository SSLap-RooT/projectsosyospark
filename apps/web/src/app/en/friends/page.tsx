import type { Metadata } from 'next';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { FriendsPage } from '../../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Friends',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnFriendsPage() {
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'friends')}
        active="friends"
      >
        <FriendsPage locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
