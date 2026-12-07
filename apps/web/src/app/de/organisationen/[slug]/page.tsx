import type { Metadata } from 'next';
import { publicOrganizationPreviewResponseSchema } from '@sosyospark/contracts';
import { AccountPageShell } from '../../../../features/shell/account-page-shell';
import { getMessages } from '../../../../features/locale';
import { OrganizationDetailPage } from '../../../../features/organizations/organizations-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicOrganizationPreviewPage } from '../../../../features/public/public-preview';
import { fetchPublicBusinessCatalog } from '../../../../features/public/public-business-catalog-fetch';
import { buildEntityMetadata, placeJsonLd } from '../../../../features/seo/public-metadata';
import { JsonLd } from '../../../../features/seo/json-ld';
import { siteOrigin } from '../../../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

async function loadOrganization(slug: string) {
  try {
    const response = await fetch(`${publicApiBase()}/organizations/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicOrganizationPreviewResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadOrganization(slug);
  if (!data) return { title: 'Unternehmen' };
  return buildEntityMetadata({
    kind: 'organization',
    locale: 'de',
    slug,
    title: data.organization.displayName,
    description:
      (data.organization.description ?? '').slice(0, 160) || data.organization.displayName,
    location: data.organization,
    image: data.organization.coverUrl,
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  const data = await loadOrganization(slug);
  const origin = await siteOrigin();
  return (
    <>
      {data ? (
        <JsonLd
          data={placeJsonLd({
            origin,
            locale: 'de',
            slug,
            name: data.organization.displayName,
            description: data.organization.description,
            addressText: data.organization.addressText,
            provinceName: data.organization.provinceName,
            districtName: data.organization.districtName,
            image: data.organization.coverUrl,
            phone: data.organization.publicPhone,
            website: data.organization.websiteUrl,
          })}
        />
      ) : null}
      <PublicDetailGate
        locale="de"
        active="organizations"
        authed={
          <AccountPageShell
            locale="de"
            messages={messages}
            returnPath={`/de/organisationen/${slug}`}
            active="organizations"
          >
            <OrganizationDetailPage locale="de" slug={slug} />
          </AccountPageShell>
        }
        fetchPreview={async () => {
          const response = await fetch(
            `${publicApiBase()}/organizations/${encodeURIComponent(slug)}`,
            { next: { revalidate: 300 } },
          );
          if (response.status === 404) return null;
          if (!response.ok)
            throw new Error('Dieses Unternehmen kann derzeit nicht geladen werden.');
          const preview = publicOrganizationPreviewResponseSchema.parse(await response.json());
          const catalog =
            preview.organization.type === 'business'
              ? await fetchPublicBusinessCatalog(preview.organization.slug)
              : null;
          return {
            provinceLabel: preview.organization.provinceName,
            districtLabel: preview.organization.districtName,
            node: (
              <PublicOrganizationPreviewPage
                locale="de"
                preview={preview.organization}
                catalog={catalog}
              />
            ),
          };
        }}
      />
    </>
  );
}
