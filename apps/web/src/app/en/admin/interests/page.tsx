import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="survey" returnPath="/en/admin/interests">
      <AdminPage locale="en" view="survey" />
    </AdminShell>
  );
}
