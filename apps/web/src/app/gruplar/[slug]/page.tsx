import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { groupPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { GroupDetailPage } from '../../../features/groups/groups-pages';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Grup', robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={groupPath('tr', slug)}
        active="groups"
      >
        <GroupDetailPage locale="tr" messages={messages} slug={slug} />
      </AuthenticatedAppShell>
    </>
  );
}
