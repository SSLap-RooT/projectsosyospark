import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { MyReportsPage } from '../../../../features/moderation/safety-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/konto/meldungen"
      active="settings"
    >
      <MyReportsPage locale="de" />
    </AuthenticatedAppShell>
  );
}
