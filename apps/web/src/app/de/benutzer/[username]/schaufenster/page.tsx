import type { Metadata } from 'next';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { ShowcaseStorePage } from '../../../../../features/showcase/showcase-store-page';
import { getMessages } from '../../../../../features/locale';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Schaufenster',
  robots: { index: false, follow: false },
};
export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={getMessages('de')}
        returnPath={`/de/benutzer/${encodeURIComponent(username)}/schaufenster`}
        active="profile"
      >
        <ShowcaseStorePage locale="de" username={username} />
      </AuthenticatedAppShell>
    </>
  );
}
