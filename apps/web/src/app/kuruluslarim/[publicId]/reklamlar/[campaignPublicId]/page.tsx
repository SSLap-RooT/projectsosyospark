import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { AdDetailPage } from '../../../../../features/ads/ads-pages';

export default async function Page({
  params,
}: {
  params: Promise<{ publicId: string; campaignPublicId: string }>;
}) {
  const { publicId, campaignPublicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath={`/kuruluslarim/${publicId}/reklamlar/${campaignPublicId}`}
      active="myOrganizations"
    >
      <AdDetailPage publicId={campaignPublicId} />
    </AuthenticatedAppShell>
  );
}
