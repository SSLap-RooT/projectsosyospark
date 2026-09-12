import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { CommunityApplicationsPage } from '../../features/governance/governance-pages';
import { authPath } from '../../features/auth/routes';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Yönetici Başvuruları',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={authPath('tr', 'communityApplications')}
        active="settings"
      >
        <CommunityApplicationsPage locale="tr" />
      </AuthenticatedAppShell>
    </>
  );
}
