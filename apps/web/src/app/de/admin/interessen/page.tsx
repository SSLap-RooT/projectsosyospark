import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="survey" returnPath="/de/admin/interessen">
      <AdminPage locale="de" view="survey" />
    </AdminShell>
  );
}
