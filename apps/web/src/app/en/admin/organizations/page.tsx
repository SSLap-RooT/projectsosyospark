import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="organizations" returnPath="/en/admin/organizations">
      <AdminPage locale="en" view="organizations" />
    </AdminShell>
  );
}
