import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="de"
      active="communityDistrict"
      returnPath="/de/admin/verwaltung-bewerbungen/bezirke"
    >
      <AdminPage locale="de" view="communityDistrict" />
    </AdminShell>
  );
}
