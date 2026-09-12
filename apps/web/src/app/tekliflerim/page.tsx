import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { MyAuctionBidsPage } from '../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/tekliflerim"
      active="auctions"
    >
      <MyAuctionBidsPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
