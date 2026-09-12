import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { AuctionDetailPage } from '../../../../features/auctions/auctions-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/ausschreibungen/${publicId}`}
      active="auctions"
    >
      <AuctionDetailPage locale="de" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
