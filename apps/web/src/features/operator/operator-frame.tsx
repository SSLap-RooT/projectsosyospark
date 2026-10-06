'use client';

import type { SessionUser } from '@sosyospark/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  IconBell,
  type IconBuilding,
  IconCalendar,
  IconComment,
  IconDocument,
  IconGavel,
  IconHome,
  IconImage,
  IconInbox,
  IconList,
  IconLogout,
  IconMegaphone,
  IconSettings,
  IconSparkle,
  IconTag,
  IconUser,
  IconUsers,
  IconWallet,
} from '../../components/icons';
import { logout } from '../auth/api';
import { helpPath, supportCopy } from '../support/support-copy';
import type { Locale, Messages } from '../locale';
import { ThemeToggle } from '../theme/theme-toggle';
import { BrandMark } from '../shell/brand-mark';
import { useOnlinePresence } from '../shell/use-online-presence';
import { OperatorLinkProvider } from './operator-links';
import { OperatorNotificationBell } from './operator-notification-bell';
import {
  operatorNav,
  operatorPanelRoot,
  operatorSectionPath,
  operatorSettingsPath,
  type OperatorKind,
  type OperatorSection,
} from './operator-routes';

export const operatorSectionLabels: Record<Locale, Record<OperatorSection, string>> = {
  tr: {
    home: 'Genel bakış',
    profile: 'Profil',
    posts: 'Gönderiler',
    announcements: 'Duyurular',
    menu: 'Menü',
    facilities: 'İmkanlar',
    gallery: 'Galeri',
    campaigns: 'Kampanyalar',
    ads: 'Reklamlar',
    auctions: 'İhaleler',
    hosting: 'Ev Sahipliği Fırsatları',
    wallet: 'Katılım Haklarım',
    staff: 'Personel',
    events: 'Etkinlikler',
    messages: 'Sistem mesajları',
    notifications: 'Bildirimler',
    settings: 'Ayarlar',
  },
  en: {
    home: 'Overview',
    profile: 'Profile',
    posts: 'Posts',
    announcements: 'Announcements',
    menu: 'Menu',
    facilities: 'Facilities',
    gallery: 'Gallery',
    campaigns: 'Campaigns',
    ads: 'Ads',
    auctions: 'Auctions',
    hosting: 'Hosting opportunities',
    wallet: 'Participation Rights',
    staff: 'Staff',
    events: 'Events',
    messages: 'System messages',
    notifications: 'Notifications',
    settings: 'Settings',
  },
  de: {
    home: 'Übersicht',
    profile: 'Profil',
    posts: 'Beiträge',
    announcements: 'Mitteilungen',
    menu: 'Speisekarte',
    facilities: 'Ausstattung',
    gallery: 'Galerie',
    campaigns: 'Kampagnen',
    ads: 'Anzeigen',
    auctions: 'Ausschreibungen',
    hosting: 'Gastgebermöglichkeiten',
    wallet: 'Teilnahmerechte',
    staff: 'Personal',
    events: 'Veranstaltungen',
    messages: 'Systemnachrichten',
    notifications: 'Benachrichtigungen',
    settings: 'Einstellungen',
  },
};

const icons: Record<OperatorSection, typeof IconBuilding> = {
  home: IconHome,
  profile: IconUser,
  posts: IconComment,
  announcements: IconDocument,
  menu: IconList,
  facilities: IconSparkle,
  gallery: IconImage,
  campaigns: IconTag,
  ads: IconMegaphone,
  auctions: IconGavel,
  hosting: IconCalendar,
  wallet: IconWallet,
  staff: IconUsers,
  events: IconCalendar,
  messages: IconInbox,
  notifications: IconBell,
  settings: IconSettings,
};

export function OperatorFrame({
  locale,
  messages,
  kind,
  section,
  user,
  children,
}: {
  locale: Locale;
  messages: Messages;
  kind: OperatorKind;
  section: OperatorSection | null;
  user: SessionUser;
  children: ReactNode;
}) {
  const router = useRouter();
  useOnlinePresence(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const title = kind === 'business' ? panelTitle(locale).business : panelTitle(locale).institution;
  const orgName = user.managedOrganization?.displayName ?? title;
  const items = operatorNav(kind);

  useEffect(() => {
    setNavOpen(false);
  }, [section]);

  useEffect(() => {
    if (!navOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [navOpen]);

  return (
    <OperatorLinkProvider locale={locale} kind={kind}>
      <div className="operator-shell">
        <header className="operator-shell__top">
          <button
            type="button"
            className="operator-shell__menu-btn"
            aria-expanded={navOpen}
            aria-controls="operator-nav"
            onClick={() => setNavOpen((open) => !open)}
          >
            <span className="operator-shell__menu-icon" aria-hidden="true" />
            <span className="ss-visually-hidden">{title}</span>
          </button>
          <Link className="app-brand" href={operatorPanelRoot(locale, kind)}>
            <BrandMark className="app-brand__mark" title={messages.a11y.brandMark} />
            <span className="app-brand__name">{messages.brandName}</span>
          </Link>
          <div className="operator-shell__top-copy">
            <strong>{title}</strong>
            <span>{orgName}</span>
          </div>
          <div className="operator-shell__top-actions">
            <OperatorNotificationBell locale={locale} kind={kind} userId={user.id} />
            <ThemeToggle locale={locale} variant="icon" />
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              disabled={loggingOut}
              onClick={() => {
                setLoggingOut(true);
                void logout()
                  .then(() => {
                    router.replace(authLogin(locale));
                    router.refresh();
                  })
                  .finally(() => setLoggingOut(false));
              }}
            >
              <IconLogout size={16} />
              {messages.auth.logout}
            </button>
          </div>
        </header>
        <div className="operator-shell__body">
          {navOpen ? (
            <button
              type="button"
              className="operator-shell__backdrop"
              aria-label={
                locale === 'en' ? 'Close menu' : locale === 'de' ? 'Menü schließen' : 'Menüyü kapat'
              }
              onClick={() => setNavOpen(false)}
            />
          ) : null}
          <nav
            id="operator-nav"
            className={navOpen ? 'operator-shell__nav is-open' : 'operator-shell__nav'}
            aria-label={title}
          >
            {items.map((item) => {
              const Icon = icons[item];
              const href =
                item === 'settings'
                  ? operatorSettingsPath(locale, kind, 'general')
                  : operatorSectionPath(locale, kind, item);
              const active = item === section;
              return (
                <Link
                  key={item}
                  href={href}
                  className={
                    active
                      ? 'operator-shell__link operator-shell__link--active'
                      : 'operator-shell__link'
                  }
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setNavOpen(false)}
                >
                  <Icon size={18} />
                  {operatorSectionLabels[locale][item]}
                </Link>
              );
            })}
            <Link
              className="operator-shell__link"
              href={helpPath(locale)}
              onClick={() => setNavOpen(false)}
            >
              {supportCopy[locale].help}
            </Link>
          </nav>
          <main className="operator-shell__main">{children}</main>
        </div>
      </div>
    </OperatorLinkProvider>
  );
}

function panelTitle(locale: Locale) {
  if (locale === 'en') return { business: 'Business panel', institution: 'Institution panel' };
  if (locale === 'de')
    return { business: 'Unternehmensbereich', institution: 'Institutionsbereich' };
  return { business: 'İşletme Paneli', institution: 'Kurum Paneli' };
}

function authLogin(locale: Locale) {
  if (locale === 'en') return '/en/login';
  if (locale === 'de') return '/de/anmelden';
  return '/giris';
}
