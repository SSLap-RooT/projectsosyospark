import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="suspicious" returnPath="/en/admin/suspicious-activity">
      <AdminPage locale="en" view="suspicious" />
    </AdminShell>
  );
}
