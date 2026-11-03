import type { Metadata } from 'next';
import { buildHomeMetadata } from '../../features/seo/public-metadata';
import { PublicHomeRoute } from '../../features/public/public-home-route';

export const dynamic = 'force-dynamic';

const TITLE = 'SosyoSpark — lokale Veranstaltungen, Communities und Betriebe';
const DESCRIPTION =
  'Entdecke Veranstaltungen, Communities und Betriebe in deiner Provinz und deinem Bezirk. SosyoSpark ist ein lokales soziales Netzwerk in der Türkei.';

export const metadata: Metadata = buildHomeMetadata({
  locale: 'de',
  title: TITLE,
  description: DESCRIPTION,
});

export default function HomePage() {
  return <PublicHomeRoute locale="de" />;
}
