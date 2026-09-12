import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="eventCategories" returnPath="/en/admin/event-categories">
      <AdminPage locale="en" view="eventCategories" />
    </AdminShell>
  );
}
