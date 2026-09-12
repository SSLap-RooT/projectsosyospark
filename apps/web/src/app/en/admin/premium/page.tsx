import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="premium" returnPath="/en/admin/premium">
      <AdminPage locale="en" view="premium" />
    </AdminShell>
  );
}
