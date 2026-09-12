import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminFinancePage } from '../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="finance" returnPath="/yonetim/finans">
      <AdminFinancePage locale="tr" />
    </AdminShell>
  );
}
