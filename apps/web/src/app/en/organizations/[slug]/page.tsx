import { AccountPageShell } from '../../../../features/shell/account-page-shell';
import { getMessages } from '../../../../features/locale';
import { OrganizationDetailPage } from '../../../../features/organizations/organizations-pages';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('en');
  return (
    <AccountPageShell
      locale="en"
      messages={messages}
      returnPath={`/en/organizations/${slug}`}
      active="organizations"
    >
      <OrganizationDetailPage locale="en" slug={slug} />
    </AccountPageShell>
  );
}
