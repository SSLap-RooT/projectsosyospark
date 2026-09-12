import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyOrganizationsPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/my-organizations"
      active="myOrganizations"
    >
      <MyOrganizationsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
