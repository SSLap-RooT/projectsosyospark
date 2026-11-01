import type { Metadata } from 'next';
import { publicPostPreviewResponseSchema } from '@sosyospark/contracts';
import { getMessages } from '../../../features/locale';
import { PostDetailPage } from '../../../features/feed/post-detail-page';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from '../../../features/public/public-detail-gate';
import { PublicPostPreviewPage } from '../../../features/public/public-preview';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  try {
    const response = await fetch(`${publicApiBase()}/posts/${encodeURIComponent(publicId)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { title: 'Gönderi' };
    const data = publicPostPreviewResponseSchema.parse(await response.json());
    const description =
      (data.post.body ?? '').slice(0, 160) || `${data.post.author.displayName} gönderisi`;
    const image = data.post.media.find((item) => item.mediaType === 'image')?.url;
    return {
      title: `${data.post.author.displayName} · Gönderi`,
      description,
      openGraph: {
        title: `${data.post.author.displayName} · Gönderi`,
        description,
        ...(image ? { images: [image] } : {}),
      },
    };
  } catch {
    return { title: 'Gönderi' };
  }
}

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('tr');
  return (
    <PublicDetailGate
      locale="tr"
      active="home"
      authed={
        <AuthenticatedAppShell
          locale="tr"
          messages={messages}
          returnPath={`/gonderi/${publicId}`}
          active="home"
        >
          <PostDetailPage publicId={publicId} locale="tr" messages={messages} backHref="/" />
        </AuthenticatedAppShell>
      }
      fetchPreview={async () => {
        const response = await fetch(`${publicApiBase()}/posts/${encodeURIComponent(publicId)}`, {
          next: { revalidate: 300 },
        });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Gönderi şu anda yüklenemiyor.');
        const data = publicPostPreviewResponseSchema.parse(await response.json());
        return {
          provinceLabel: data.post.provinceName,
          districtLabel: data.post.districtName ?? '',
          node: <PublicPostPreviewPage locale="tr" preview={data.post} />,
        };
      }}
    />
  );
}
