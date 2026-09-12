import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="badges" returnPath="/en/admin/badges">
      <AdminPage locale="en" view="badges" />
    </AdminShell>
  );
}
