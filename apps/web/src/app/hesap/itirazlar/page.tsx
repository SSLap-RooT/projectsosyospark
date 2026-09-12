import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyAppealsPage } from '../../../features/moderation/safety-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/hesap/itirazlar"
      active="settings"
    >
      <MyAppealsPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
