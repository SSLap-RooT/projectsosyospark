import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { MyAppealsPage } from '../../../../features/moderation/safety-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/account/appeals"
      active="settings"
    >
      <MyAppealsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
