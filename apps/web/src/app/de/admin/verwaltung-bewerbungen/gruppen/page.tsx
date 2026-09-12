import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="de"
      active="communityGroup"
      returnPath="/de/admin/verwaltung-bewerbungen/gruppen"
    >
      <AdminPage locale="de" view="communityGroup" />
    </AdminShell>
  );
}
