import { redirect } from 'next/navigation';
import { loadWeeklyQuestion } from '../../../../features/neighborhoods/weekly-route';
import { weeklyPath } from '../../../../features/neighborhoods/shared';
import type { Metadata } from 'next';
import { publicPostPreviewResponseSchema } from '@sosyospark/contracts';
import { getMessages } from '../../../../features/locale';
import { PostDetailPage } from '../../../../features/feed/post-detail-page';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicPostPreviewPage } from '../../../../features/public/public-preview';
import { buildEntityMetadata, articleJsonLd } from '../../../../features/seo/public-metadata';
import { JsonLd } from '../../../../features/seo/json-ld';
import { siteOrigin } from '../../../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

async function loadPost(publicId: string) {
  try {
    const response = await fetch(`${publicApiBase()}/posts/${encodeURIComponent(publicId)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicPostPreviewResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

function firstImage(post: { media: { mediaType: string; url: string }[] }): string | null {
  return post.media.find((item) => item.mediaType === 'image')?.url ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  const question = await loadWeeklyQuestion(publicId);
  if (question)
    return {
      title: question.question + ' · SosyoSpark',
      alternates: { canonical: weeklyPath('de', publicId) },
    };
  const data = await loadPost(publicId);
  if (!data) return { title: 'Beitrag' };
  return buildEntityMetadata({
    kind: 'post',
    locale: 'de',
    slug: publicId,
    title: `${data.post.author.displayName} · Beitrag`,
    description:
      (data.post.body ?? '').slice(0, 160) || `Ein Beitrag von ${data.post.author.displayName}`,
    image: firstImage(data.post),
    type: 'article',
  });
}

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('de');
  if (await loadWeeklyQuestion(publicId)) redirect(weeklyPath('de', publicId));
  const data = await loadPost(publicId);
  const origin = await siteOrigin();
  return (
    <>
      {data ? (
        <JsonLd
          data={articleJsonLd({
            origin,
            locale: 'de',
            publicId,
            headline: `${data.post.author.displayName} · Beitrag`,
            body: data.post.body ?? '',
            publishedAt: data.post.publishedAt,
            authorName: data.post.author.displayName,
            image: firstImage(data.post),
          })}
        />
      ) : null}
      <PublicDetailGate
        locale="de"
        active="home"
        authed={
          <AuthenticatedAppShell
            locale="de"
            messages={messages}
            returnPath={`/de/beitraege/${publicId}`}
            active="home"
          >
            <PostDetailPage publicId={publicId} locale="de" messages={messages} backHref="/de" />
          </AuthenticatedAppShell>
        }
        fetchPreview={async () => {
          const response = await fetch(`${publicApiBase()}/posts/${encodeURIComponent(publicId)}`, {
            next: { revalidate: 300 },
          });
          if (response.status === 404) return null;
          if (!response.ok) throw new Error('Dieser Beitrag kann gerade nicht geladen werden.');
          const preview = publicPostPreviewResponseSchema.parse(await response.json());
          return {
            provinceLabel: preview.post.provinceName,
            districtLabel: preview.post.districtName ?? '',
            node: <PublicPostPreviewPage locale="de" preview={preview.post} />,
          };
        }}
      />
    </>
  );
}
