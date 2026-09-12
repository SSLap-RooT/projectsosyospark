import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { DiscoverPage } from '../../../features/discover/discover-page';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Entdecken', robots: { index: false, follow: false } };

export default async function Page() {
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'explore')}
        active="explore"
      >
        <DiscoverPage locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
