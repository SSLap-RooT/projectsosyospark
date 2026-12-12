import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { RegisterServiceWorker } from '../features/pwa/register-sw';
import { ThemeProvider } from '../features/theme/theme-provider';
import { THEME_BOOTSTRAP_SCRIPT } from '../features/theme/theme';
import { SiteFooter } from '../features/shell/site-footer';
import { CookieConsent } from '../features/legal/cookie-consent';
import { JsonLd } from '../features/seo/json-ld';
import { siteJsonLd } from '../features/seo/public-metadata';
import './globals.css';

/*
 * The origin the site is published under, used for the site-level structured
 * data. It matches `metadataBase` so the JSON-LD ids and the canonical URLs
 * cannot disagree.
 */
const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://sosyospark.com';

/*
 * The bundled variable font includes Turkish glyphs and all existing weights.
 * Both production and CI build from these same bytes without a network fetch.
 */
const jakarta = localFont({
  src: './fonts/PlusJakartaSans-Variable.ttf',
  weight: '400 800',
  style: 'normal',
  display: 'swap',
  variable: '--ss-font-jakarta',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://sosyospark.com'),
  title: {
    default: 'SosyoSpark',
    template: '%s · SosyoSpark',
  },
  description: 'SosyoSpark — yerel sosyal platform uygulama kabuğu',
  applicationName: 'SosyoSpark',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'SosyoSpark',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png?v=brand-v1', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=brand-v1', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/icon-192.png?v=brand-v1', sizes: '192x192', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#eaf0f7',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Set by middleware on every rendered request. Reading it also makes the page
  // dynamic, which these pages already are (`no-store` HTML), so nothing is lost.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  // 42 routes are English or German. Declaring every document Turkish made a
  // screen reader pronounce them with a Turkish voice and told crawlers the
  // wrong language, contradicting the hreflang set on the same page.
  const locale = requestHeaders.get('x-locale') ?? 'tr';

  return (
    <html lang={locale} className={jakarta.variable} suppressHydrationWarning>
      <head>
        {/*
          Browsers hide the nonce value once the script has run, so the client
          reads back an empty attribute and React reports a hydration mismatch
          on every page. The value is per request and cannot be reconciled, so
          the attribute is exempted from the comparison.
        */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }}
        />
        <JsonLd data={siteJsonLd({ origin: SITE_ORIGIN })} />
      </head>
      <body style={{ fontFamily: 'var(--ss-font-sans)' }}>
        <ThemeProvider persistRemote>
          {children}
          <SiteFooter />
          <CookieConsent />
        </ThemeProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
