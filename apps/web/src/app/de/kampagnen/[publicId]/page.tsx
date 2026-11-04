import type { Metadata } from 'next';
import { publicCampaignPreviewResponseSchema } from '@sosyospark/contracts';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { CampaignDetailPage } from '../../../../features/campaigns/campaigns-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicCampaignPreviewPage } from '../../../../features/public/public-preview';
import { buildEntityMetadata, offerJsonLd } from '../../../../features/seo/public-metadata';
import { JsonLd } from '../../../../features/seo/json-ld';
import { siteOrigin } from '../../../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

async function loadCampaign(publicId: string) {
  try {
    const response = await fetch(`${publicApiBase()}/campaigns/${encodeURIComponent(publicId)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicCampaignPreviewResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  const data = await loadCampaign(publicId);
  if (!data) return { title: 'Kampagne' };
  return buildEntityMetadata({
    kind: 'campaign',
    locale: 'de',
    slug: publicId,
    title: data.campaign.title,
    description: data.campaign.description,
    image: data.campaign.imageUrl,
  });
}

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('de');
  const data = await loadCampaign(publicId);
  const origin = await siteOrigin();
  return (
    <>
      {data ? (
        <JsonLd
          data={offerJsonLd({
            origin,
            locale: 'de',
            publicId,
            title: data.campaign.title,
            description: data.campaign.description,
            organizationName: data.campaign.organizationName,
            image: data.campaign.imageUrl,
            benefitText: data.campaign.benefitText,
            status: data.campaign.status,
            endsAt: data.campaign.endsAt,
          })}
        />
      ) : null}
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
          const preview = publicCampaignPreviewResponseSchema.parse(await response.json());
          return {
            provinceLabel: preview.campaign.provinceName,
            districtLabel: preview.campaign.districtName ?? '',
            node: <PublicCampaignPreviewPage locale="de" preview={preview.campaign} />,
          };
        }}
      />
    </>
  );
}
