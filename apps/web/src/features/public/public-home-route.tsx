import { publicHomeResponseSchema, type PublicHomeResponse } from '@sosyospark/contracts';
import { fetchSession } from '../auth/session';
import { HtmlLang } from '../locale/html-lang';
import { getMessages, type Locale } from '../locale';
import { AuthenticatedAppShell } from '../shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from './public-detail-gate';
import { PublicHomePage } from './public-home-page';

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

const LOAD_FAILED: Record<Locale, string> = {
  tr: 'Ana sayfa şu anda yüklenemiyor.',
  en: 'The homepage cannot be loaded right now.',
  de: 'Die Startseite kann gerade nicht geladen werden.',
};

export async function PublicHomeRoute({ locale }: { locale: Locale }) {
  const messages = getMessages(locale);
  const session = await fetchSession();
  const data = await loadHome();
  const home = locale === 'tr' ? '/' : `/${locale}`;

  // Signed-in members keep the real shell (and its onboarding/account-kind
  // gates) but now see the homepage instead of being bounced to /giris.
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
        >
          {data ? (
            <PublicHomePage locale={locale} data={data} />
          ) : (
            <p className="ss-note">{LOAD_FAILED[locale]}</p>
          )}
        </AuthenticatedAppShell>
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
        return {
          provinceLabel: PROVINCE_LABEL[locale],
          districtLabel: '',
          node: <PublicHomePage locale={locale} data={data} />,
        };
      }}
    />
  );
}
