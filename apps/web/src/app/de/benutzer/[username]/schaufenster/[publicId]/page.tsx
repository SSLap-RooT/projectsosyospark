import type { Metadata } from 'next';
import { requireAuth } from '../../../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../../features/locale';
import { ShowcaseItemPage } from '../../../../../../features/showcase/showcase-item-page';
import { AuthenticatedAppShell } from '../../../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Schaufenster Artikel',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function DeShowcaseItemPage({
  params,
}: {
  params: Promise<{ username: string; publicId: string }>;
}) {
  const { username, publicId } = await params;
  const messages = getMessages('de');
  const returnPath = `/de/benutzer/${username}/schaufenster/${publicId}`;
  const user = await requireAuth('de', returnPath);
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={returnPath}
        active="profile"
        user={user}
      >
        <ShowcaseItemPage locale="de" messages={messages} username={username} publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
