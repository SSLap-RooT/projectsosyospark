import type { Metadata } from 'next';
import { requireAuth } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { PublicProfilePage } from '../../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kullanıcı',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function TrPublicUserPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const messages = getMessages('tr');
  const user = await requireAuth('tr', `/kullanici/${username}`);
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={`/kullanici/${username}`}
        active="profile"
        user={user}
      >
        <PublicProfilePage locale="tr" messages={messages} username={username} />
      </AuthenticatedAppShell>
    </>
  );
}
