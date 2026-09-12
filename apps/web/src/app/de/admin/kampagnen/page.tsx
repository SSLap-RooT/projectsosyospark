import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminCampaignsPage } from '../../../../features/campaigns/campaigns-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="campaigns" returnPath="/de/admin/kampagnen">
      <AdminCampaignsPage locale="de" />
    </AdminShell>
  );
}
