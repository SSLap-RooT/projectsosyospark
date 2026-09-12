import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { MyShowcaseManager } from '../../../../features/showcase/my-showcase-manager';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Showcase',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnMyShowcasePage() {
  const messages = getMessages('en');
  const returnPath = '/en/account/showcase';
  const user = await requireAuth('en', returnPath);
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={returnPath}
        active="myShowcase"
        user={user}
      >
        <MyShowcaseManager locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
