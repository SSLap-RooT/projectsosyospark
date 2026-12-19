import { AdminEmailGate } from './admin-email-gate';
import './admin-security.css';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandMark } from '../shell/brand-mark';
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
import { adminPath } from './admin-path';
import { AdminNavScroll } from './admin-nav-scroll';
import { AdminRoleProvider } from './admin-role';
import { OnlinePresence } from '../shell/use-online-presence';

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
    <AdminEmailGate>
      <div className="adm">
        <OnlinePresence />
        <a className="adm-skip" href="#admin-main">
          {labels.skipToContent}
        </a>
        <header className="adm-topbar">
          <div className="adm-topbar__inner">
            <Link className="adm-topbar__brand" href={authPath(locale, 'adminDashboard')}>
              <BrandMark className="app-brand__mark" title={messages.a11y.brandMark} />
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
            <AdminNavScroll
              active={active}
              locale={locale}
              groups={groups.map((group) => ({
                caption: labels.sections[group.caption],
                items: group.items.map((item) => ({
                  key: item.key,
                  label: labels.nav[item.key],
                  href: adminPath(locale, item.route),
                  icon: item.icon,
                })),
              }))}
            />
          </nav>

          <main className="adm-main" id="admin-main" tabIndex={-1}>
            {/* Rol, yalnız süper yöneticiye açık eylemleri arayüzde gizlemek için
              aşağı akar; yetki kontrolü yine arka uçtadır. */}
            <AdminRoleProvider role={user.platformRole}>{children}</AdminRoleProvider>
          </main>
        </div>
      </div>
    </AdminEmailGate>
  );
}
