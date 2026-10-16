import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import '@sosyospark/ui/styles.css';
import { RegisterServiceWorker } from '../features/pwa/register-sw';
import { ThemeProvider } from '../features/theme/theme-provider';
import { THEME_BOOTSTRAP_SCRIPT } from '../features/theme/theme';
import { SiteFooter } from '../features/shell/site-footer';
import { CookieConsent } from '../features/legal/cookie-consent';
import './globals.css';

/*
 * `latin-ext` is required: Turkish is the primary locale and needs İ, ı, ş, ğ.
 * Self-hosted through next/font so the design system font actually loads
 * instead of silently falling back to whatever the device happens to have.
 */
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--ss-font-jakarta',
});

export const metadata: Metadata = {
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
  themeColor: '#f3f5f8',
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
