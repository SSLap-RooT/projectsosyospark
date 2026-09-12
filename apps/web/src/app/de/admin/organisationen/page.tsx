import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="organizations" returnPath="/de/admin/organisationen">
      <AdminPage locale="de" view="organizations" />
    </AdminShell>
  );
}
