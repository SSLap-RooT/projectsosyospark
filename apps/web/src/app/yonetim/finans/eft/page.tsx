import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminEftPage } from '../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="financeEft" returnPath="/yonetim/finans/eft">
      <AdminEftPage locale="tr" />
    </AdminShell>
  );
}
