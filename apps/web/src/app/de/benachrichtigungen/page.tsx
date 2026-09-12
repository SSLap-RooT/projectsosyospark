import { requireAuth } from '../../../features/auth/require-auth';
import { NotificationsPage } from '../../../features/feed/notifications-page';
import { HtmlLang } from '../../../features/locale/html-lang';
import { buildDistrictPath, getMessages } from '../../../features/locale';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export default async function Page() {
  const messages = getMessages('de');
  const user = await requireAuth('de', '/de/benachrichtigungen');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath="/de/benachrichtigungen"
        active="notifications"
        user={user}
      >
        <NotificationsPage
          messages={messages}
          locale="de"
          homeHref={
            user.location
              ? buildDistrictPath('de', user.location.provinceSlug, user.location.districtSlug)
              : '/de'
          }
        />
      </AuthenticatedAppShell>
    </>
  );
}
