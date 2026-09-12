import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="appeals" returnPath="/en/admin/appeals">
      <AdminPage locale="en" view="appeals" />
    </AdminShell>
  );
}
