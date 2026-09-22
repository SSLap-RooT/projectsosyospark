import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminAdsPage } from '../../../features/ads/admin-manual-ads';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="ads" returnPath="/yonetim/reklamlar">
      <AdminAdsPage locale="tr" />
    </AdminShell>
  );
}
