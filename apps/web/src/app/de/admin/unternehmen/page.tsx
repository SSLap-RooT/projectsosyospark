import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="businesses" returnPath="/de/admin/unternehmen">
      <AdminPage locale="de" view="businesses" />
    </AdminShell>
  );
}
