import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="badges" returnPath="/de/admin/abzeichen">
      <AdminPage locale="de" view="badges" />
    </AdminShell>
  );
}
