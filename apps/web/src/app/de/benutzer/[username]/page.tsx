import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { PublicProfilePage } from '../../../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Benutzer',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function DePublicUserPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const messages = getMessages('de');
  const user = await requireAuth('de', `/de/benutzer/${username}`);
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={`/de/benutzer/${username}`}
        active="profile"
        user={user}
      >
        <PublicProfilePage locale="de" messages={messages} username={username} />
      </AuthenticatedAppShell>
    </>
  );
}
