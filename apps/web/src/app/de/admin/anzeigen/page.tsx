import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminAdsPage } from '../../../../features/ads/admin-manual-ads';

export default async function Page() {
  return (
    <AdminShell locale="de" active="ads" returnPath="/de/admin/anzeigen">
      <AdminAdsPage locale="de" />
    </AdminShell>
  );
}
