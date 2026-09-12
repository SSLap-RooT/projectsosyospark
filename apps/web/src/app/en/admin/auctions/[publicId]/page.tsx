import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminAuctionDetailPage } from '../../../../../features/auctions/auctions-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AdminShell locale="en" active="auctions" returnPath={`/en/admin/auctions/${publicId}`}>
      <AdminAuctionDetailPage locale="en" publicId={publicId} />
    </AdminShell>
  );
}
