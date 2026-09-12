import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="en"
      active="communityProvince"
      returnPath="/en/admin/governance-applications/provinces"
    >
      <AdminPage locale="en" view="communityProvince" />
    </AdminShell>
  );
}
