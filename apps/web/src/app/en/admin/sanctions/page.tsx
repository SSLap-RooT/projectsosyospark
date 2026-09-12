import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="sanctions" returnPath="/en/admin/sanctions">
      <AdminPage locale="en" view="sanctions" />
    </AdminShell>
  );
}
