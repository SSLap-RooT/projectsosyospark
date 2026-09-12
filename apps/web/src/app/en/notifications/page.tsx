import { requireAuth } from '../../../features/auth/require-auth';
import { NotificationsPage } from '../../../features/feed/notifications-page';
import { HtmlLang } from '../../../features/locale/html-lang';
import { buildDistrictPath, getMessages } from '../../../features/locale';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';

export default async function Page() {
  const messages = getMessages('en');
  const user = await requireAuth('en', '/en/notifications');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath="/en/notifications"
        active="notifications"
        user={user}
      >
        <NotificationsPage
          messages={messages}
          locale="en"
          homeHref={
            user.location
              ? buildDistrictPath('en', user.location.provinceSlug, user.location.districtSlug)
              : '/en'
          }
        />
      </AuthenticatedAppShell>
    </>
  );
}
