import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadWebEnv } from '@sosyospark/config';
import { publicPassportResponseSchema } from '@sosyospark/contracts';
import { PublicPassportPage } from '../../../../features/passport/public-passport-page';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const metadata: Metadata = {
  title: 'Sosyal Pasaport',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};
export default async function Page({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(shareId))
    notFound();
  const response = await fetch(
    `${loadWebEnv().API_INTERNAL_URL}/api/v1/passport/share/${encodeURIComponent(shareId)}`,
    { cache: 'no-store' },
  );
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Pasaport şu anda yüklenemiyor.');
  const data = publicPassportResponseSchema.parse(await response.json());
  return <PublicPassportPage data={data} />;
}
