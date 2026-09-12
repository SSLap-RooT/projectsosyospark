import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { SavedPage } from '../../../features/saved/saved-page';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Gespeichert', robots: { index: false, follow: false } };

export default async function Page() {
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'saved')}
        active="saved"
      >
        <SavedPage locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
