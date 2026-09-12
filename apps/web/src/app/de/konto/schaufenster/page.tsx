import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { MyShowcaseManager } from '../../../../features/showcase/my-showcase-manager';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mein Schaufenster',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function DeMyShowcasePage() {
  const messages = getMessages('de');
  const returnPath = '/de/konto/schaufenster';
  const user = await requireAuth('de', returnPath);
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={returnPath}
        active="myShowcase"
        user={user}
      >
        <MyShowcaseManager locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
