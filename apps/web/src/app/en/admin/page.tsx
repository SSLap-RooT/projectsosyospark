import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="dashboard" returnPath="/en/admin">
      <AdminPage locale="en" view="dashboard" />
    </AdminShell>
  );
}
