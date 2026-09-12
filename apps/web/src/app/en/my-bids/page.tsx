import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyAuctionBidsPage } from '../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/my-bids"
      active="auctions"
    >
      <MyAuctionBidsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
