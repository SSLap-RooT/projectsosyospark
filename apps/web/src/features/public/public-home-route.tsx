import { publicHomeResponseSchema, type PublicHomeResponse } from '@sosyospark/contracts';
import { fetchSession } from '../auth/session';
import { HtmlLang } from '../locale/html-lang';
import { getMessages, type Locale } from '../locale';
import { AuthenticatedAppShell } from '../shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from './public-detail-gate';
import { PublicHomePage } from './public-home-page';
import { loadPublicNews } from '../news/public-news-fetch';

/**
 * Shared body for the three homepages.
 *
 * `/`, `/en` and `/de` render the same public surface in different languages —
 * the only per-locale difference is the locale handed to the shell and to
 * `PublicHomePage`, whose copy table already covers all three. Keeping one
 * implementation is what stops the localized homes from drifting apart.
 */
export async function loadHome(): Promise<PublicHomeResponse | null> {
  try {
    const response = await fetch(`${publicApiBase()}/home`, { next: { revalidate: 300 } });
    if (!response.ok) return null;
    return publicHomeResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

/** Province label shown in the guest gate; the Turkish home covers the country. */
const PROVINCE_LABEL: Record<Locale, string> = {
  tr: 'Türkiye',
  en: 'Türkiye',
  de: 'Türkei',
};

export async function PublicHomeRoute({ locale }: { locale: Locale }) {
  const messages = getMessages(locale);
  const session = await fetchSession();
  const data = await loadHome();
  const home = locale === 'tr' ? '/' : `/${locale}`;

  // Signed-in members get the feed, not the marketing homepage.
  //
  // `PublicHomePage` is a guest surface: hero, "Ücretsiz katıl" and platform
  // totals. Handing it to a signed-in member as `children` made `/` look like a
  // logged-out landing page even though the top bar showed the signed-in user,
  // which reads as "the site thinks I am logged out". `AuthenticatedAppShell`
  // without children falls through to `AppShell`'s `feedUser` branch, which
  // renders `FeedExperience` — the same feed as `/kesfet`.
  if (session.authenticated) {
    return (
      <>
        <HtmlLang locale={locale} />
        <AuthenticatedAppShell
          locale={locale}
          messages={messages}
          returnPath={home}
          active="home"
          user={session.user}
        />
      </>
    );
  }

  return (
    <PublicDetailGate
      locale={locale}
      active="home"
      authed={null}
      fetchPreview={async () => {
        if (!data) return null;
        const news = await loadPublicNews({ limit: 4 });
        return {
          provinceLabel: PROVINCE_LABEL[locale],
          districtLabel: '',
          node: <PublicHomePage locale={locale} data={data} news={news?.entries ?? []} />,
        };
      }}
    />
  );
}
