import { AccountPageShell } from '../../../features/shell/account-page-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationDetailPage } from '../../../features/organizations/organizations-pages';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('tr');
  return (
    <AccountPageShell
      locale="tr"
      messages={messages}
      returnPath={`/isletmeler/${slug}`}
      active="organizations"
    >
      <OrganizationDetailPage locale="tr" slug={slug} />
    </AccountPageShell>
  );
}
