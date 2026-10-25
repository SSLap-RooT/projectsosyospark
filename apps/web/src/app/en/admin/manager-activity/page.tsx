import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default function Page() {
  return (
    <AdminShell locale="en" active="activity" returnPath="/en/admin/manager-activity">
      <AdminPage locale="en" view="activity" />
    </AdminShell>
  );
}
