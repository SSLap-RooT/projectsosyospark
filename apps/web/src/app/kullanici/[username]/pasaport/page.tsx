import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { getMessages } from '../../../../features/locale';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { PassportPage } from '../../../../features/passport/passport-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Sosyal Pasaport',
  robots: { index: false, follow: false },
};
export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const path = `/kullanici/${encodeURIComponent(username)}/pasaport`;
  const user = await requireAuth('tr', path);
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={getMessages('tr')}
        returnPath={path}
        active="profile"
        user={user}
      >
        <PassportPage username={username} />
      </AuthenticatedAppShell>
    </>
  );
}
