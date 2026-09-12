import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="de"
      active="eventCategories"
      returnPath="/de/admin/veranstaltungskategorien"
    >
      <AdminPage locale="de" view="eventCategories" />
    </AdminShell>
  );
}
