import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { authPath } from '../../features/auth/routes';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';
import { FriendRequestsPage } from '../../features/social/social-pages';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Arkadaşlık istekleri',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function TrFriendRequestsPage() {
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'friendRequests')}
        active="friends"
      >
        <FriendRequestsPage locale="tr" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
