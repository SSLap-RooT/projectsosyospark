import type { Metadata } from 'next';
import { publicGroupPreviewResponseSchema } from '@sosyospark/contracts';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { groupPath } from '../../../../features/auth/routes';
import { getMessages } from '../../../../features/locale';
import { GroupDetailPage } from '../../../../features/groups/groups-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicGroupPreviewPage } from '../../../../features/public/public-preview';
import { buildEntityMetadata, groupJsonLd } from '../../../../features/seo/public-metadata';
import { JsonLd } from '../../../../features/seo/json-ld';
import { siteOrigin } from '../../../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

async function loadGroup(slug: string) {
  try {
    const response = await fetch(`${publicApiBase()}/groups/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicGroupPreviewResponseSchema.parse(await response.json());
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
  const data = await loadGroup(slug);
  if (!data) return { title: 'Gruppe' };
  return buildEntityMetadata({
    kind: 'group',
    locale: 'de',
    slug,
    title: data.group.name,
    description: data.group.description,
    location: data.group,
    image: data.group.coverUrl,
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  const data = await loadGroup(slug);
  const origin = await siteOrigin();
  return (
    <>
      {data ? (
        <JsonLd
          data={groupJsonLd({
            origin,
            locale: 'de',
            slug,
            name: data.group.name,
            description: data.group.description,
            image: data.group.coverUrl,
          })}
        />
      ) : null}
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
          const preview = publicGroupPreviewResponseSchema.parse(await response.json());
          return {
            provinceLabel: preview.group.provinceName,
            districtLabel: preview.group.districtName ?? '',
            node: <PublicGroupPreviewPage locale="de" preview={preview.group} />,
          };
        }}
      />
    </>
  );
}
