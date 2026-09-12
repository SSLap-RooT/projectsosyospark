import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="events" returnPath="/en/admin/events">
      <AdminPage locale="en" view="events" />
    </AdminShell>
  );
}
