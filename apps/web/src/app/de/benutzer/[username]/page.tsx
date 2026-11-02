import type { Metadata } from 'next';
import { publicProfilePreviewResponseSchema } from '@sosyospark/contracts';
import { getMessages } from '../../../../features/locale';
import { PublicProfilePage } from '../../../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicProfilePreviewPage } from '../../../../features/public/public-preview';
import { publicUserPath } from '../../../../features/auth/routes';
import {
  buildEntityMetadata,
  profileDescription,
  profileJsonLd,
} from '../../../../features/seo/public-metadata';
import { JsonLd } from '../../../../features/seo/json-ld';
import { siteOrigin } from '../../../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

async function loadProfile(username: string) {
  try {
    const response = await fetch(`${publicApiBase()}/profiles/${encodeURIComponent(username)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicProfilePreviewResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const data = await loadProfile(username);
  if (!data) return { title: 'Benutzer' };
  return buildEntityMetadata({
    kind: 'profile',
    locale: 'de',
    slug: username,
    title: data.profile.displayName,
    description: profileDescription({
      locale: 'de',
      displayName: data.profile.displayName,
      bio: data.profile.bio,
      provinceName: data.profile.location?.provinceName ?? null,
      memberSince: data.profile.memberSince ?? null,
    }),
    image: data.profile.coverUrl ?? data.profile.avatar.avatarUrl,
    type: 'profile',
  });
}

export default async function DePublicUserPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const messages = getMessages('de');
  const data = await loadProfile(username);
  const origin = await siteOrigin();
  return (
    <>
      {data ? (
        <JsonLd
          data={profileJsonLd({
            origin,
            locale: 'de',
            username,
            displayName: data.profile.displayName,
            description: data.profile.bio,
            image: data.profile.coverUrl ?? data.profile.avatar.avatarUrl,
          })}
        />
      ) : null}
      <PublicDetailGate
        locale="de"
        active="profile"
        authed={
          <AuthenticatedAppShell
            locale="de"
            messages={messages}
            returnPath={publicUserPath('de', username)}
            active="profile"
          >
            <PublicProfilePage locale="de" messages={messages} username={username} />
          </AuthenticatedAppShell>
        }
        fetchPreview={async () => {
          const response = await fetch(
            `${publicApiBase()}/profiles/${encodeURIComponent(username)}`,
            { next: { revalidate: 300 } },
          );
          if (response.status === 404) return null;
          if (!response.ok) throw new Error('Dieses Profil kann gerade nicht geladen werden.');
          const preview = publicProfilePreviewResponseSchema.parse(await response.json());
          return {
            provinceLabel: preview.profile.location?.provinceName ?? '',
            districtLabel: preview.profile.location?.districtName ?? '',
            node: <PublicProfilePreviewPage locale="de" preview={preview.profile} />,
          };
        }}
      />
    </>
  );
}
