import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { CreateGroupPage } from '../../../../features/groups/groups-pages';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Gruppe erstellen',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'createGroup')}
        active="groups"
      >
        <CreateGroupPage locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
