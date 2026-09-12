import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="groupCategories" returnPath="/en/admin/group-categories">
      <AdminPage locale="en" view="groupCategories" />
    </AdminShell>
  );
}
