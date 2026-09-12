import type { Metadata } from 'next';
import { authPath } from '../../features/auth/routes';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';
import { FriendsPage } from '../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Arkadaşlar',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function TrFriendsPage() {
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'friends')}
        active="friends"
      >
        <FriendsPage locale="tr" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
