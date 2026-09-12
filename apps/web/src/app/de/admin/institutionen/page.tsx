import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="institutions" returnPath="/de/admin/institutionen">
      <AdminPage locale="de" view="institutions" />
    </AdminShell>
  );
}
