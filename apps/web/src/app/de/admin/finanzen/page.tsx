import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminFinancePage } from '../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="finance" returnPath="/de/admin/finanzen">
      <AdminFinancePage locale="de" />
    </AdminShell>
  );
}
