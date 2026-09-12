import { AdminShell } from '../../../../../features/admin/admin-shell';
import { CreateAuctionPage } from '../../../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="auctions" returnPath="/de/admin/ausschreibungen/erstellen">
      <CreateAuctionPage locale="de" />
    </AdminShell>
  );
}
