import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminFinancePage } from '../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="finance" returnPath="/en/admin/finance">
      <AdminFinancePage locale="en" />
    </AdminShell>
  );
}
