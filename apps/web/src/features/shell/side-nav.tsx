'use client';

import Link from 'next/link';
import { cn } from '@sosyospark/ui';
import { authPath } from '../auth/routes';
import { helpPath, supportCopy } from '../support/support-copy';
import type { Locale, Messages } from '../locale';
import {
  manageNav,
  primaryNav,
  secondaryNav,
  type ShellNavItem,
  type ShellNavKey,
} from './shell-nav';

export interface SideNavProps {
  messages: Messages;
  locale: Locale;
  homeHref: string;
  active: ShellNavKey;
  unreadCount: number;
  isAdmin: boolean;
  managesOrganization: boolean;
  canAccessAuctions: boolean;
}

export function SideNav({
  messages,
  locale,
  homeHref,
  active,
  unreadCount,
  isAdmin,
  managesOrganization,
  canAccessAuctions,
}: SideNavProps) {
  function renderGroup(items: ShellNavItem[], caption?: string) {
    const visible = items.filter((item) => {
      if (item.gate === 'admin') return isAdmin;
      if (item.gate === 'organizations') return managesOrganization;
      if (item.gate === 'auctions') return canAccessAuctions;
      return true;
    });
    if (visible.length === 0) return null;
    return (
      <ul className="app-sidenav__group">
        {caption ? <li className="app-sidenav__caption">{caption}</li> : null}
        {visible.map((item) => {
          const href = item.routeKey ? authPath(locale, item.routeKey) : homeHref;
          const isActive = item.key === active;
          const count = item.key === 'messages' ? unreadCount : 0;
          return (
            <li key={item.key}>
              <Link
                href={href}
                className={cn('app-sidenav__link', isActive ? 'is-active' : undefined)}
                aria-current={isActive ? 'page' : undefined}
              >
                <item.Icon size={22} />
                <span className="app-sidenav__label">{item.label(messages)}</span>
                {count > 0 ? (
                  <span className="app-sidenav__count" aria-label={messages.shell.unread}>
                    {count > 99 ? '99+' : count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <nav className="app-sidenav" aria-label={messages.mainNavLabel} tabIndex={0}>
      {renderGroup(primaryNav)}
      {renderGroup(secondaryNav, messages.shell.accountSection)}
      {renderGroup(manageNav, messages.shell.manageSection)}
      <Link className="app-sidenav__link" href={helpPath(locale)}>
        {supportCopy[locale].help}
      </Link>
    </nav>
  );
}
