import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="events" returnPath="/de/admin/veranstaltungen">
      <AdminPage locale="de" view="events" />
    </AdminShell>
  );
}
