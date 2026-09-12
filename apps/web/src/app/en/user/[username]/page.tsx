import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { PublicProfilePage } from '../../../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'User',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnPublicUserPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const messages = getMessages('en');
  const user = await requireAuth('en', `/en/user/${username}`);
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={`/en/user/${username}`}
        active="profile"
        user={user}
      >
        <PublicProfilePage locale="en" messages={messages} username={username} />
      </AuthenticatedAppShell>
    </>
  );
}
