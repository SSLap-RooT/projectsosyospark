import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminAuctionsPage } from '../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="auctions" returnPath="/yonetim/ihaleler">
      <AdminAuctionsPage locale="tr" />
    </AdminShell>
  );
}
