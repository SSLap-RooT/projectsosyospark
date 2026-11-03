import type { Metadata } from 'next';
import { buildHomeMetadata } from '../features/seo/public-metadata';
import { PublicHomeRoute } from '../features/public/public-home-route';

export const dynamic = 'force-dynamic';

const TITLE = 'SosyoSpark — yerel etkinlikler, topluluklar ve işletmeler';
const DESCRIPTION =
  'Yaşadığın il ve ilçedeki etkinlikleri, toplulukları ve işletmeleri keşfet. SosyoSpark Türkiye genelinde yerel sosyal ağ.';

export const metadata: Metadata = buildHomeMetadata({
  locale: 'tr',
  title: TITLE,
  description: DESCRIPTION,
});

export default function HomePage() {
  return <PublicHomeRoute locale="tr" />;
}
