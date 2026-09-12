import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminAuctionDetailPage } from '../../../../features/auctions/auctions-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AdminShell locale="tr" active="auctions" returnPath={`/yonetim/ihaleler/${publicId}`}>
      <AdminAuctionDetailPage locale="tr" publicId={publicId} />
    </AdminShell>
  );
}
