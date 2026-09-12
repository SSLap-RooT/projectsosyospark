import type { Metadata } from 'next';
import { requireAuth } from '../../../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../../features/locale';
import { ShowcaseItemPage } from '../../../../../../features/showcase/showcase-item-page';
import { AuthenticatedAppShell } from '../../../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Showcase Item',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnShowcaseItemPage({
  params,
}: {
  params: Promise<{ username: string; publicId: string }>;
}) {
  const { username, publicId } = await params;
  const messages = getMessages('en');
  const returnPath = `/en/user/${username}/showcase/${publicId}`;
  const user = await requireAuth('en', returnPath);
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={returnPath}
        active="profile"
        user={user}
      >
        <ShowcaseItemPage locale="en" messages={messages} username={username} publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
