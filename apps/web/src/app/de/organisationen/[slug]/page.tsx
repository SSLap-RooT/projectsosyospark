import { AccountPageShell } from '../../../../features/shell/account-page-shell';
import { getMessages } from '../../../../features/locale';
import { OrganizationDetailPage } from '../../../../features/organizations/organizations-pages';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  return (
    <AccountPageShell
      locale="de"
      messages={messages}
      returnPath={`/de/organisationen/${slug}`}
      active="organizations"
    >
      <OrganizationDetailPage locale="de" slug={slug} />
    </AccountPageShell>
  );
}
