import { requireAuth } from '../../features/auth/require-auth';
import { NotificationsPage } from '../../features/feed/notifications-page';
import { HtmlLang } from '../../features/locale/html-lang';
import { buildDistrictPath, getMessages } from '../../features/locale';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';

export default async function Page() {
  const messages = getMessages('tr');
  const user = await requireAuth('tr', '/bildirimler');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath="/bildirimler"
        active="notifications"
        user={user}
      >
        <NotificationsPage
          messages={messages}
          locale="tr"
          homeHref={
            user.location
              ? buildDistrictPath('tr', user.location.provinceSlug, user.location.districtSlug)
              : '/'
          }
        />
      </AuthenticatedAppShell>
    </>
  );
}
