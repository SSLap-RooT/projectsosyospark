import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { FollowingOrganizationsPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/following"
      active="organizations"
    >
      <FollowingOrganizationsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
