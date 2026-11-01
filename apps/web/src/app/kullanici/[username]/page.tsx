import type { Metadata } from 'next';
import { publicProfilePreviewResponseSchema } from '@sosyospark/contracts';
import { getMessages } from '../../../features/locale';
import { PublicProfilePage } from '../../../features/social/social-pages';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from '../../../features/public/public-detail-gate';
import { PublicProfilePreviewPage } from '../../../features/public/public-preview';
import { publicUserPath } from '../../../features/auth/routes';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  try {
    const response = await fetch(`${publicApiBase()}/profiles/${encodeURIComponent(username)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { title: 'Kullanıcı' };
    const data = publicProfilePreviewResponseSchema.parse(await response.json());
    const description = (data.profile.bio ?? '').slice(0, 160) || data.profile.displayName;
    return {
      title: data.profile.displayName,
      description,
      openGraph: {
        title: data.profile.displayName,
        description,
        ...(data.profile.coverUrl ? { images: [data.profile.coverUrl] } : {}),
      },
    };
  } catch {
    return { title: 'Kullanıcı' };
  }
}

export default async function TrPublicUserPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const messages = getMessages('tr');
  return (
    <PublicDetailGate
      locale="tr"
      active="profile"
      authed={
        <AuthenticatedAppShell
          locale="tr"
          messages={messages}
          returnPath={publicUserPath('tr', username)}
          active="profile"
        >
          <PublicProfilePage locale="tr" messages={messages} username={username} />
        </AuthenticatedAppShell>
      }
      fetchPreview={async () => {
        const response = await fetch(
          `${publicApiBase()}/profiles/${encodeURIComponent(username)}`,
          {
            next: { revalidate: 300 },
          },
        );
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Profil şu anda yüklenemiyor.');
        const data = publicProfilePreviewResponseSchema.parse(await response.json());
        return {
          provinceLabel: data.profile.location?.provinceName ?? '',
          districtLabel: data.profile.location?.districtName ?? '',
          node: <PublicProfilePreviewPage locale="tr" preview={data.profile} />,
        };
      }}
    />
  );
}
