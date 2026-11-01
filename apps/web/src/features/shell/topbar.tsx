'use client';

import { DropdownMenu } from '@sosyospark/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  IconBell,
  IconLogout,
  IconMapPin,
  IconSearch,
  IconSettings,
  IconUser,
  IconVerified,
} from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { logout } from '../auth/api';
import { authPath } from '../auth/routes';
import { helpPath, supportCopy } from '../support/support-copy';
import type { Locale, Messages } from '../locale';
import { ThemeToggle } from '../theme/theme-toggle';
import { BrandMark } from './brand-mark';
import { TopbarInbox } from './topbar-inbox';
import { TopbarSearch } from './topbar-search';

export interface TopbarUser {
  displayName: string;
  username: string;
  avatarUrl?: string | null;
}

export interface TopbarProps {
  messages: Messages;
  locale: Locale;
  provinceLabel: string;
  districtLabel: string;
  homeHref: string;
  locationHref: string;
  notificationsHref: string;
  messagesHref: string;
  friendsHref: string;
  user?: TopbarUser | null;
  profileHref?: string;
  settingsHref?: string;
  loginHref?: string;
  unreadCount?: number;
  messageUnreadCount?: number;
  notificationRevision?: number;
  messageRevision?: number;
  onNotificationsChanged?: () => void;
  notificationsActive?: boolean;
  mobileMenu?: ReactNode;
}

export function Topbar({
  messages,
  locale,
  provinceLabel,
  districtLabel,
  homeHref,
  locationHref,
  notificationsHref,
  messagesHref,
  friendsHref,
  user,
  profileHref,
  settingsHref,
  loginHref,
  unreadCount = 0,
  messageUnreadCount = 0,
  notificationRevision = 0,
  messageRevision = 0,
  onNotificationsChanged = () => undefined,
  notificationsActive = false,
  mobileMenu,
}: TopbarProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const location = [provinceLabel, districtLabel].filter(Boolean).join(' · ');
  const authenticated = Boolean(user && profileHref && settingsHref);

  return (
    <header className="app-topbar">
      <div className="app-topbar__inner">
        {mobileMenu}
        <Link className="app-brand" href={homeHref}>
          <BrandMark className="app-brand__mark" title={messages.a11y.brandMark} />
          <span className="app-brand__name">{messages.brandName}</span>
        </Link>

        <Link
          className="app-topbar__place"
          href={locationHref}
          title={location}
          aria-label={`${messages.locationLabel}: ${location}`}
        >
          <IconMapPin size={16} />
          <span className="ss-truncate">{location}</span>
        </Link>

        {authenticated ? (
          <div className="app-topbar__search">
            <TopbarSearch messages={messages} locale={locale} />
          </div>
        ) : null}

        <div className="app-topbar__actions">
          <span className="app-topbar__theme">
            <ThemeToggle locale={locale} variant="icon" />
          </span>

          {authenticated ? (
            <button
              type="button"
              className="app-iconbtn app-topbar__search-toggle"
              aria-label={messages.a11y.openSearch}
              aria-expanded={mobileSearch}
              onClick={() => setMobileSearch((current) => !current)}
            >
              <IconSearch size={22} />
            </button>
          ) : null}

          {authenticated ? (
            <TopbarInbox
              locale={locale}
              messages={messages}
              homeHref={homeHref}
              messagesHref={messagesHref}
              notificationsHref={notificationsHref}
              messageUnreadCount={messageUnreadCount}
              notificationUnreadCount={unreadCount}
              messageRevision={messageRevision}
              notificationRevision={notificationRevision}
              onNotificationsChanged={onNotificationsChanged}
            />
          ) : (
            <Link
              className={`app-iconbtn${notificationsActive ? ' is-active' : ''}`}
              href={notificationsHref}
              aria-label={messages.a11y.openNotifications}
            >
              <IconBell size={22} />
            </Link>
          )}

          {user && profileHref && settingsHref ? (
            <DropdownMenu
              aria-label={messages.profileMenuLabel}
              trigger={
                <button
                  type="button"
                  className="app-topbar__avatar"
                  aria-label={messages.a11y.openProfileMenu}
                >
                  <UserAvatar name={user.displayName} src={user.avatarUrl} size="sm" />
                </button>
              }
              items={[
                {
                  key: 'profile',
                  label: (
                    <span className="ss-cluster ss-cluster--tight">
                      <IconUser size={18} />
                      {messages.auth.profileLink}
                    </span>
                  ),
                  onSelect: () => router.push(profileHref),
                },
                {
                  key: 'friends',
                  label: (
                    <span className="ss-cluster ss-cluster--tight">
                      <IconUser size={18} />
                      {messages.desktopNav.friends}
                    </span>
                  ),
                  onSelect: () => router.push(friendsHref),
                },
                {
                  key: 'badges',
                  label: (
                    <span className="ss-cluster ss-cluster--tight">
                      <IconVerified size={18} />
                      {messages.social.badgesTitle}
                    </span>
                  ),
                  onSelect: () => router.push(authPath(locale, 'badges')),
                },
                {
                  key: 'settings',
                  label: (
                    <span className="ss-cluster ss-cluster--tight">
                      <IconSettings size={18} />
                      {messages.desktopNav.settings}
                    </span>
                  ),
                  onSelect: () => router.push(settingsHref),
                },
                {
                  key: 'help',
                  label: supportCopy[locale].help,
                  onSelect: () => router.push(helpPath(locale)),
                },
                {
                  key: 'logout',
                  danger: true,
                  disabled: loggingOut,
                  label: (
                    <span className="ss-cluster ss-cluster--tight">
                      <IconLogout size={18} />
                      {messages.auth.logout}
                    </span>
                  ),
                  onSelect: () => {
                    if (loggingOut) return;
                    setLoggingOut(true);
                    void logout()
                      .then(() => {
                        router.replace(loginHref ?? authPath(locale, 'login'));
                        router.refresh();
                      })
                      .catch(() => setLoggingOut(false));
                  },
                },
              ]}
            />
          ) : (
            <Link
              className="ss-button ss-button--primary ss-button--sm ss-btn-pill"
              href={loginHref ?? authPath(locale, 'login')}
            >
              {messages.auth.loginLink}
            </Link>
          )}
        </div>
      </div>

      {mobileSearch && authenticated ? (
        <div className="app-topbar__search-sheet">
          <TopbarSearch messages={messages} locale={locale} variant="page" autoFocus />
        </div>
      ) : null}
    </header>
  );
}
