import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="audit" returnPath="/de/admin/audit">
      <AdminPage locale="de" view="audit" />
    </AdminShell>
  );
}
