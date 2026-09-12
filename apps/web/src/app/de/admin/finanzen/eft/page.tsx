import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminEftPage } from '../../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="financeEft" returnPath="/de/admin/finanzen/eft">
      <AdminEftPage locale="de" />
    </AdminShell>
  );
}
