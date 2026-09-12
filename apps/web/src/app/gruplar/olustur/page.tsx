import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { CreateGroupPage } from '../../../features/groups/groups-pages';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Grup oluştur',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'createGroup')}
        active="groups"
      >
        <CreateGroupPage locale="tr" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
