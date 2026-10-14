import type { Metadata } from 'next';
import { publicOrganizationPreviewResponseSchema } from '@sosyospark/contracts';
import { AccountPageShell } from '../../../features/shell/account-page-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationDetailPage } from '../../../features/organizations/organizations-pages';
import { PublicDetailGate, publicApiBase } from '../../../features/public/public-detail-gate';
import { PublicOrganizationPreviewPage } from '../../../features/public/public-preview';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const response = await fetch(`${publicApiBase()}/organizations/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { title: 'İşletme' };
    const data = publicOrganizationPreviewResponseSchema.parse(await response.json());
    const description =
      (data.organization.description ?? '').slice(0, 160) || data.organization.displayName;
    return {
      title: data.organization.displayName,
      description,
      openGraph: {
        title: data.organization.displayName,
        description,
        ...(data.organization.coverUrl ? { images: [data.organization.coverUrl] } : {}),
      },
    };
  } catch {
    return { title: 'İşletme' };
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('tr');
  return (
    <PublicDetailGate
      locale="tr"
      active="organizations"
      authed={
        <AccountPageShell
          locale="tr"
          messages={messages}
          returnPath={`/isletmeler/${slug}`}
          active="organizations"
        >
          <OrganizationDetailPage locale="tr" slug={slug} />
        </AccountPageShell>
      }
      fetchPreview={async () => {
        const response = await fetch(
          `${publicApiBase()}/organizations/${encodeURIComponent(slug)}`,
          { next: { revalidate: 300 } },
        );
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('İşletme şu anda yüklenemiyor.');
        const data = publicOrganizationPreviewResponseSchema.parse(await response.json());
        return {
          provinceLabel: data.organization.provinceName,
          districtLabel: data.organization.districtName,
          node: <PublicOrganizationPreviewPage locale="tr" preview={data.organization} />,
        };
      }}
    />
  );
}
