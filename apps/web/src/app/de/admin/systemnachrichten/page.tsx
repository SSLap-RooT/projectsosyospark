import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="systemMessages" returnPath="/de/admin/systemnachrichten">
      <AdminPage locale="de" view="systemMessages" />
    </AdminShell>
  );
}
