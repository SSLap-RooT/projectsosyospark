import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { MyOrganizationsPage } from '../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/kuruluslarim"
      active="myOrganizations"
    >
      <MyOrganizationsPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
