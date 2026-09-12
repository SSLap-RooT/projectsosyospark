import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="de"
      active="communityProvince"
      returnPath="/de/admin/verwaltung-bewerbungen/provinzen"
    >
      <AdminPage locale="de" view="communityProvince" />
    </AdminShell>
  );
}
