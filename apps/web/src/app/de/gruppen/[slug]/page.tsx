import type { Metadata } from 'next';
import { publicGroupPreviewResponseSchema } from '@sosyospark/contracts';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { groupPath } from '../../../../features/auth/routes';
import { getMessages } from '../../../../features/locale';
import { GroupDetailPage } from '../../../../features/groups/groups-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicGroupPreviewPage } from '../../../../features/public/public-preview';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const response = await fetch(`${publicApiBase()}/groups/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { title: 'Gruppe' };
    const data = publicGroupPreviewResponseSchema.parse(await response.json());
    const description = data.group.description.slice(0, 160);
    return {
      title: data.group.name,
      description,
      openGraph: {
        title: data.group.name,
        description,
        ...(data.group.coverUrl ? { images: [data.group.coverUrl] } : {}),
      },
    };
  } catch {
    return { title: 'Gruppe' };
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  return (
    <PublicDetailGate
      locale="de"
      active="groups"
      authed={
        <AuthenticatedAppShell
          locale="de"
          messages={messages}
          returnPath={groupPath('de', slug)}
          active="groups"
        >
          <GroupDetailPage locale="de" messages={messages} slug={slug} />
        </AuthenticatedAppShell>
      }
      fetchPreview={async () => {
        const response = await fetch(`${publicApiBase()}/groups/${encodeURIComponent(slug)}`, {
          next: { revalidate: 300 },
        });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Diese Gruppe kann derzeit nicht geladen werden.');
        const data = publicGroupPreviewResponseSchema.parse(await response.json());
        return {
          provinceLabel: data.group.provinceName,
          districtLabel: data.group.districtName ?? '',
          node: <PublicGroupPreviewPage locale="de" preview={data.group} />,
        };
      }}
    />
  );
}
