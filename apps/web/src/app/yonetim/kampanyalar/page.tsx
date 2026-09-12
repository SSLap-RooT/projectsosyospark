import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminCampaignsPage } from '../../../features/campaigns/campaigns-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="campaigns" returnPath="/yonetim/kampanyalar">
      <AdminCampaignsPage locale="tr" />
    </AdminShell>
  );
}
