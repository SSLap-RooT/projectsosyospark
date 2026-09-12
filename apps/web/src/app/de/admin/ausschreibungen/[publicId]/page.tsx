import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminAuctionDetailPage } from '../../../../../features/auctions/auctions-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AdminShell locale="de" active="auctions" returnPath={`/de/admin/ausschreibungen/${publicId}`}>
      <AdminAuctionDetailPage locale="de" publicId={publicId} />
    </AdminShell>
  );
}
