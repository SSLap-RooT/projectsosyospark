import type { Metadata } from 'next';
import { requireAuth } from '../../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../features/locale';
import { ShowcaseItemPage } from '../../../../../features/showcase/showcase-item-page';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Vitrin Ürünü',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function TrShowcaseItemPage({
  params,
}: {
  params: Promise<{ username: string; publicId: string }>;
}) {
  const { username, publicId } = await params;
  const messages = getMessages('tr');
  const user = await requireAuth('tr', `/kullanici/${username}/vitrin/${publicId}`);
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={`/kullanici/${username}/vitrin/${publicId}`}
        active="profile"
        user={user}
      >
        <ShowcaseItemPage locale="tr" messages={messages} username={username} publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
