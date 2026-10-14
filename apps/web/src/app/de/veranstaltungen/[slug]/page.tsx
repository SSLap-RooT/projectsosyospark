import type { Metadata } from 'next';
import { publicEventPreviewResponseSchema } from '@sosyospark/contracts';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { EventDetailPage } from '../../../../features/events/events-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicEventPreviewPage } from '../../../../features/public/public-preview';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const response = await fetch(`${publicApiBase()}/events/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { title: 'Veranstaltung' };
    const data = publicEventPreviewResponseSchema.parse(await response.json());
    const description = data.event.description.slice(0, 160);
    return {
      title: data.event.title,
      description,
      openGraph: {
        title: data.event.title,
        description,
        ...(data.event.coverUrl ? { images: [data.event.coverUrl] } : {}),
      },
    };
  } catch {
    return { title: 'Veranstaltung' };
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  return (
    <PublicDetailGate
      locale="de"
      active="events"
      authed={
        <AuthenticatedAppShell
          locale="de"
          messages={messages}
          returnPath={`/de/veranstaltungen/${slug}`}
          active="events"
        >
          <EventDetailPage locale="de" slug={slug} />
        </AuthenticatedAppShell>
      }
      fetchPreview={async () => {
        const response = await fetch(`${publicApiBase()}/events/${encodeURIComponent(slug)}`, {
          next: { revalidate: 300 },
        });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Diese Veranstaltung kann derzeit nicht geladen werden.');
        const data = publicEventPreviewResponseSchema.parse(await response.json());
        return {
          provinceLabel: data.event.provinceName,
          districtLabel: data.event.districtName ?? '',
          node: <PublicEventPreviewPage locale="de" preview={data.event} />,
        };
      }}
    />
  );
}
