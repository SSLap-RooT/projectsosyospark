import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { CreateGroupPage } from '../../../../features/groups/groups-pages';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Create group',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={authPath('en', 'createGroup')}
        active="groups"
      >
        <CreateGroupPage locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
