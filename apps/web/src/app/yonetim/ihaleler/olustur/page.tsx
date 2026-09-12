import { AdminShell } from '../../../../features/admin/admin-shell';
import { CreateAuctionPage } from '../../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="auctions" returnPath="/yonetim/ihaleler/olustur">
      <CreateAuctionPage locale="tr" />
    </AdminShell>
  );
}
