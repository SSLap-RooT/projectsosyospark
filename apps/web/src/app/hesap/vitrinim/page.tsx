import type { Metadata } from 'next';
import { requireAuth } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';
import { MyShowcaseManager } from '../../../features/showcase/my-showcase-manager';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Vitrinim',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function TrMyShowcasePage() {
  const messages = getMessages('tr');
  const user = await requireAuth('tr', '/hesap/vitrinim');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath="/hesap/vitrinim"
        active="myShowcase"
        user={user}
      >
        <MyShowcaseManager locale="tr" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
