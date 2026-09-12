import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="sanctions" returnPath="/de/admin/sanktionen">
      <AdminPage locale="de" view="sanctions" />
    </AdminShell>
  );
}
