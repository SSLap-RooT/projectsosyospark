import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default function Page() {
  return (
    <AdminShell locale="de" active="activity" returnPath="/de/admin/verwalter-aktivitaeten">
      <AdminPage locale="de" view="activity" />
    </AdminShell>
  );
}
