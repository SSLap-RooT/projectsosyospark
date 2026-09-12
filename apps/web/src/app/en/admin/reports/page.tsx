import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="reports" returnPath="/en/admin/reports">
      <AdminPage locale="en" view="reports" />
    </AdminShell>
  );
}
