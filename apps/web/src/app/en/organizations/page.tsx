import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationsListPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/organizations"
      active="organizations"
    >
      <OrganizationsListPage locale="en" />
    </AuthenticatedAppShell>
  );
}
