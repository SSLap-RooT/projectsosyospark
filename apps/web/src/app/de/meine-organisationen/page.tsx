import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyOrganizationsPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/meine-organisationen"
      active="myOrganizations"
    >
      <MyOrganizationsPage locale="de" />
    </AuthenticatedAppShell>
  );
}
