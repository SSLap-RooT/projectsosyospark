import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="appeals" returnPath="/de/admin/einsprueche">
      <AdminPage locale="de" view="appeals" />
    </AdminShell>
  );
}
