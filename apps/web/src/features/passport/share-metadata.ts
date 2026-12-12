import type { Metadata } from 'next';
export const passportShareMetadata: Metadata = {
  title: 'Sosyal Pasaport',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
  openGraph: {
    title: 'SosyoSpark Sosyal Pasaportu',
    description: 'Keşfet · Bağlan · Paylaş',
    siteName: 'SosyoSpark',
    type: 'website',
    images: [
      {
        url: '/share/sosyospark-logo-v1.png',
        width: 512,
        height: 512,
        type: 'image/png',
        alt: 'SosyoSpark logosu',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'SosyoSpark Sosyal Pasaportu',
    images: ['/share/sosyospark-logo-v1.png'],
  },
};
