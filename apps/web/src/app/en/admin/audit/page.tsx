import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="audit" returnPath="/en/admin/audit">
      <AdminPage locale="en" view="audit" />
    </AdminShell>
  );
}
