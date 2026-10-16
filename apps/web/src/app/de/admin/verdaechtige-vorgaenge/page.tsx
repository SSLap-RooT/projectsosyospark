import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="suspicious" returnPath="/de/admin/verdaechtige-vorgaenge">
      <AdminPage locale="de" view="suspicious" />
    </AdminShell>
  );
}
