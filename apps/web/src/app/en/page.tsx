import type { Metadata } from 'next';
import { buildHomeMetadata } from '../../features/seo/public-metadata';
import { PublicHomeRoute } from '../../features/public/public-home-route';

export const dynamic = 'force-dynamic';

const TITLE = 'SosyoSpark — local events, communities and businesses';
const DESCRIPTION =
  'Find the events, communities and businesses in your province and district. SosyoSpark is a local social network across Türkiye.';

export const metadata: Metadata = buildHomeMetadata({
  locale: 'en',
  title: TITLE,
  description: DESCRIPTION,
});

export default function HomePage() {
  return <PublicHomeRoute locale="en" />;
}
