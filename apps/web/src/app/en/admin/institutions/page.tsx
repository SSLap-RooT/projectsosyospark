import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="institutions" returnPath="/en/admin/institutions">
      <AdminPage locale="en" view="institutions" />
    </AdminShell>
  );
}
