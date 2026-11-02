import type { Metadata } from 'next';
import { publicHomeResponseSchema, type PublicHomeResponse } from '@sosyospark/contracts';
import { fetchSession } from '../features/auth/session';
import { HtmlLang } from '../features/locale/html-lang';
import { getMessages } from '../features/locale';
import { AuthenticatedAppShell } from '../features/shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from '../features/public/public-detail-gate';
import { PublicHomePage } from '../features/public/public-home-page';

export const dynamic = 'force-dynamic';

const TITLE = 'SosyoSpark — yerel etkinlikler, topluluklar ve işletmeler';
const DESCRIPTION =
  'Yaşadığın il ve ilçedeki etkinlikleri, toplulukları ve işletmeleri keşfet. SosyoSpark Türkiye genelinde yerel sosyal ağ.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
    siteName: 'SosyoSpark',
    type: 'website',
    locale: 'tr_TR',
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
};

async function loadHome(): Promise<PublicHomeResponse | null> {
  try {
    const response = await fetch(`${publicApiBase()}/home`, { next: { revalidate: 300 } });
    if (!response.ok) return null;
    return publicHomeResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const messages = getMessages('tr');
  const session = await fetchSession();
  const data = await loadHome();

  // Signed-in members keep the real shell (and its onboarding/account-kind
  // gates) but now see the homepage instead of being bounced to /giris.
  if (session.authenticated) {
    return (
      <>
        <HtmlLang locale="tr" />
        <AuthenticatedAppShell
          locale="tr"
          messages={messages}
          returnPath="/"
          active="home"
          user={session.user}
        >
          {data ? (
            <PublicHomePage locale="tr" data={data} />
          ) : (
            <p className="ss-note">Ana sayfa şu anda yüklenemiyor.</p>
          )}
        </AuthenticatedAppShell>
      </>
    );
  }

  return (
    <PublicDetailGate
      locale="tr"
      active="home"
      authed={null}
      fetchPreview={async () => {
        if (!data) return null;
        return {
          provinceLabel: 'Türkiye',
          districtLabel: '',
          node: <PublicHomePage locale="tr" data={data} />,
        };
      }}
    />
  );
}
