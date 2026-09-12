import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminAuctionsPage } from '../../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="auctions" returnPath="/en/admin/auctions">
      <AdminAuctionsPage locale="en" />
    </AdminShell>
  );
}
