import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminCampaignsPage } from '../../../../features/campaigns/campaigns-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="campaigns" returnPath="/en/admin/campaigns">
      <AdminCampaignsPage locale="en" />
    </AdminShell>
  );
}
