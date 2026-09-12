import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { groupManagePath } from '../../../../../features/auth/routes';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../features/locale';
import { GroupManagePage } from '../../../../../features/groups/groups-pages';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Gruppe verwalten',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={groupManagePath('de', slug)}
        active="groups"
      >
        <GroupManagePage locale="de" messages={messages} slug={slug} />
      </AuthenticatedAppShell>
    </>
  );
}
