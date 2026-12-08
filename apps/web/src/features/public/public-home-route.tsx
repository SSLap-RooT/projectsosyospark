import { publicHomeResponseSchema, type PublicHomeResponse } from '@sosyospark/contracts';
import { fetchSession } from '../auth/session';
import type { Locale } from '../locale';
import { PublicDetailGate, publicApiBase } from './public-detail-gate';
import { PublicHomePage } from './public-home-page';
import { loadPublicNews } from '../news/public-news-fetch';
import { redirect } from 'next/navigation';
import { postLoginPath } from '../auth/account-kind';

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
  const session = await fetchSession();

  if (session.authenticated) {
    redirect(postLoginPath(session.user, locale));
  }

  const data = await loadHome();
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
