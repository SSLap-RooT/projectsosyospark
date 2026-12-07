import type { Metadata } from 'next';
import { publicEventPreviewResponseSchema } from '@sosyospark/contracts';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { EventDetailPage } from '../../../../features/events/events-pages';
import { PublicDetailGate, publicApiBase } from '../../../../features/public/public-detail-gate';
import { PublicEventPreviewPage } from '../../../../features/public/public-preview';
import { buildEntityMetadata, eventJsonLd } from '../../../../features/seo/public-metadata';
import { JsonLd } from '../../../../features/seo/json-ld';
import { siteOrigin } from '../../../../features/public/site-origin';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

async function loadEvent(slug: string) {
  try {
    const response = await fetch(`${publicApiBase()}/events/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicEventPreviewResponseSchema.parse(await response.json());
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
  const data = await loadEvent(slug);
  if (!data) return { title: 'Veranstaltung' };
  return buildEntityMetadata({
    kind: 'event',
    locale: 'de',
    slug,
    title: data.event.title,
    description: data.event.summary || data.event.description,
    location: data.event,
    image: data.event.coverUrl,
    type: 'article',
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('de');
  const data = await loadEvent(slug);
  const origin = await siteOrigin();
  return (
    <>
      {data ? (
        <JsonLd
          data={eventJsonLd({
            origin,
            locale: 'de',
            slug,
            name: data.event.title,
            description: data.event.description,
            startsAt: data.event.startsAt,
            endsAt: data.event.endsAt,
            venueName: data.event.venueName,
            addressText: data.event.addressText,
            provinceName: data.event.provinceName,
            districtName: data.event.districtName,
            image: data.event.coverUrl,
            organizerName: data.event.organizerDisplayName,
          })}
        />
      ) : null}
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
          if (!response.ok)
            throw new Error('Diese Veranstaltung kann derzeit nicht geladen werden.');
          const preview = publicEventPreviewResponseSchema.parse(await response.json());
          return {
            provinceLabel: preview.event.provinceName,
            districtLabel: preview.event.districtName ?? '',
            node: <PublicEventPreviewPage locale="de" preview={preview.event} />,
          };
        }}
      />
    </>
  );
}
