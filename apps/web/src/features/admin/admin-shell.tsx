import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconShield } from '../../components/icons';
import { authPath } from '../auth/routes';
import { requireAuth } from '../auth/require-auth';
import { buildDistrictPath, getMessages, type Locale } from '../locale';
import { ThemeToggle } from '../theme/theme-toggle';
import {
  adminLabels,
  isPlatformAdmin,
  isSuperAdminOnlyNavKey,
  visibleAdminNavGroups,
  type AdminNavKey,
} from './admin-nav';

export type { AdminNavKey } from './admin-nav';
export { adminLabels } from './admin-nav';

/**
 * Admin console frame. Deliberately separate from the social shell so admin work
 * never mixes into the member experience, while still using the same tokens.
 */
export async function AdminShell({
  locale,
  active,
  returnPath,
  children,
}: {
  locale: Locale;
  active: AdminNavKey;
  returnPath: string;
  children: ReactNode;
}) {
  const user = await requireAuth(locale, returnPath);
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const homeHref = user.location
    ? buildDistrictPath(locale, user.location.provinceSlug, user.location.districtSlug)
    : authPath(locale, 'profile');

  if (!isPlatformAdmin(user)) {
    redirect(homeHref);
  }
  // Nav'da gizlenen her sayfa burada da kapalıdır; tek kaynak admin-nav tanımı.
  if (isSuperAdminOnlyNavKey(active) && user.platformRole !== 'super_admin') {
    redirect(homeHref);
  }

  const groups = visibleAdminNavGroups(user);

  return (
    <div className="adm">
      <header className="adm-topbar">
        <div className="adm-topbar__inner">
          <Link className="adm-topbar__brand" href={authPath(locale, 'adminDashboard')}>
            <IconShield />
            <strong>{messages.brandName}</strong>
            <span className="adm-topbar__tag">{labels.tag}</span>
          </Link>
          <div className="adm-topbar__actions">
            <ThemeToggle locale={locale} variant="icon" />
            <Link className="adm-topbar__link" href={homeHref}>
              {labels.backToApp}
            </Link>
          </div>
        </div>
      </header>

      <div className="adm-body">
        <nav className="adm-nav" aria-label={labels.console}>
          <div className="adm-nav__scroll">
            {user.platformRole === 'super_admin' ? (
              <Link
                className="adm-nav__link"
                href={locale === 'tr' ? '/yonetim/iletisim' : `/${locale}/admin/contact`}
              >
                {locale === 'tr'
                  ? 'İletişim talepleri'
                  : locale === 'en'
                    ? 'Contact requests'
                    : 'Kontaktanfragen'}
              </Link>
            ) : null}
            {groups.map((group) => (
              <div key={group.caption}>
                <p className="adm-nav__caption">{labels.sections[group.caption]}</p>
                <ul className="adm-nav__group">
                  {group.items.map((item) => (
                    <li key={item.key}>
                      <Link
                        className={`adm-nav__link${item.key === active ? ' is-active' : ''}`}
                        href={authPath(locale, item.route)}
                        aria-current={item.key === active ? 'page' : undefined}
                      >
                        {item.icon}
                        <span>{labels.nav[item.key]}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <main className="adm-main" id="admin-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
