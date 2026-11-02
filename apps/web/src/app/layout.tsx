import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { RegisterServiceWorker } from '../features/pwa/register-sw';
import { ThemeProvider } from '../features/theme/theme-provider';
import { THEME_BOOTSTRAP_SCRIPT } from '../features/theme/theme';
import { SiteFooter } from '../features/shell/site-footer';
import { CookieConsent } from '../features/legal/cookie-consent';
import './globals.css';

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
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#eaf0f7',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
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
