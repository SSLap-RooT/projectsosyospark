import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="de"
      active="locationChanges"
      returnPath="/de/admin/standortaenderungsantraege"
    >
      <AdminPage locale="de" view="locationChanges" />
    </AdminShell>
  );
}
