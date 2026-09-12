import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminEftPage } from '../../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="financeEft" returnPath="/en/admin/finance/eft">
      <AdminEftPage locale="en" />
    </AdminShell>
  );
}
