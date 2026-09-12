import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="communityGroup" returnPath="/en/admin/governance-applications">
      <AdminPage locale="en" view="communityGroup" />
    </AdminShell>
  );
}
