import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminAdsPage } from '../../../../features/ads/admin-manual-ads';

export default async function Page() {
  return (
    <AdminShell locale="en" active="ads" returnPath="/en/admin/ads">
      <AdminAdsPage locale="en" />
    </AdminShell>
  );
}
