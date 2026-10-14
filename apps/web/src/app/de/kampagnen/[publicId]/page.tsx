import type { Metadata } from 'next';
import { publicCampaignPreviewResponseSchema } from '@sosyospark/contracts';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { CampaignDetailPage } from '../../../../features/campaigns/campaigns-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicCampaignPreviewPage } from '../../../../features/public/public-preview';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  try {
    const response = await fetch(`${publicApiBase()}/campaigns/${encodeURIComponent(publicId)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { title: 'Kampagne' };
    const data = publicCampaignPreviewResponseSchema.parse(await response.json());
    const description = data.campaign.description.slice(0, 160);
    return {
      title: data.campaign.title,
      description,
      openGraph: {
        title: data.campaign.title,
        description,
        ...(data.campaign.imageUrl ? { images: [data.campaign.imageUrl] } : {}),
      },
    };
  } catch {
    return { title: 'Kampagne' };
  }
}

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('de');
  return (
    <PublicDetailGate
      locale="de"
      active="campaigns"
      authed={
        <AuthenticatedAppShell
          locale="de"
          messages={messages}
          returnPath={`/de/kampagnen/${publicId}`}
          active="campaigns"
        >
          <CampaignDetailPage locale="de" publicId={publicId} />
        </AuthenticatedAppShell>
      }
      fetchPreview={async () => {
        const response = await fetch(
          `${publicApiBase()}/campaigns/${encodeURIComponent(publicId)}`,
          { next: { revalidate: 300 } },
        );
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Diese Kampagne kann derzeit nicht geladen werden.');
        const data = publicCampaignPreviewResponseSchema.parse(await response.json());
        return {
          provinceLabel: data.campaign.provinceName,
          districtLabel: data.campaign.districtName ?? '',
          node: <PublicCampaignPreviewPage locale="de" preview={data.campaign} />,
        };
      }}
    />
  );
}
