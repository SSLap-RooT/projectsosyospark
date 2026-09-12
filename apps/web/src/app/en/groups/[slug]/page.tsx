import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { groupPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { GroupDetailPage } from '../../../../features/groups/groups-pages';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Group', robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={groupPath('en', slug)}
        active="groups"
      >
        <GroupDetailPage locale="en" messages={messages} slug={slug} />
      </AuthenticatedAppShell>
    </>
  );
}
