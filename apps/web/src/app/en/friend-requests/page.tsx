import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { FriendRequestsPage } from '../../../features/social/social-pages';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Friend requests',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnFriendRequestsPage() {
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'friendRequests')}
        active="friends"
      >
        <FriendRequestsPage locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
