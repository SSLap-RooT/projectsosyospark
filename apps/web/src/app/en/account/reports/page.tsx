import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { MyReportsPage } from '../../../../features/moderation/safety-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/account/reports"
      active="settings"
    >
      <MyReportsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
