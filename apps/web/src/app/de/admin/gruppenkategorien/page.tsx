import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="groupCategories" returnPath="/de/admin/gruppenkategorien">
      <AdminPage locale="de" view="groupCategories" />
    </AdminShell>
  );
}
