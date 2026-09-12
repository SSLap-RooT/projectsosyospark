'use client';

import Link from 'next/link';
import {
  IconCalendar,
  IconCompass,
  IconHome,
  IconPlusCircle,
  IconUser,
} from '../../components/icons';
import type { Messages } from '../locale';
import { useCompose } from '../feed/compose-sheet';

export type MobileNavKey = 'home' | 'explore' | 'create' | 'events' | 'profile';

export interface MobileBottomNavProps {
  messages: Messages;
  active?: MobileNavKey | undefined;
  homeHref?: string;
  exploreHref?: string;
  eventsHref?: string;
  profileHref?: string;
  loginHref?: string;
  composeHref?: string;
  onNavigate?: (key: MobileNavKey) => void;
}

const items: Array<{
  key: MobileNavKey;
  Icon: typeof IconHome;
  labelKey: keyof Messages['mobileNav'];
}> = [
  { key: 'home', Icon: IconHome, labelKey: 'home' },
  { key: 'explore', Icon: IconCompass, labelKey: 'explore' },
  { key: 'create', Icon: IconPlusCircle, labelKey: 'create' },
  { key: 'events', Icon: IconCalendar, labelKey: 'events' },
  { key: 'profile', Icon: IconUser, labelKey: 'profile' },
];

export function MobileBottomNav({
  messages,
  active,
  homeHref,
  exploreHref,
  eventsHref,
  profileHref,
  loginHref,
  composeHref,
  onNavigate,
}: MobileBottomNavProps) {
  const compose = useCompose();
  const targets: Record<MobileNavKey, string | undefined> = {
    home: homeHref,
    explore: exploreHref,
    create: composeHref,
    events: eventsHref,
    profile: profileHref ?? loginHref,
  };

  return (
    <nav className="app-tabbar" aria-label={messages.mobileNavLabel}>
      <ul className="app-tabbar__list">
        {items.map((item) => {
          const isActive = active === item.key;
          const className = ['app-tabbar__item', isActive ? 'is-active' : '']
            .filter(Boolean)
            .join(' ');
          const label = messages.mobileNav[item.labelKey];
          const href = targets[item.key];
          const isCreate = item.key === 'create';

          return (
            <li key={item.key}>
              {isCreate && compose ? (
                <button
                  type="button"
                  className={`${className} app-tabbar__item--create`}
                  aria-label={label}
                  onClick={() => {
                    onNavigate?.('create');
                    compose.openCompose();
                  }}
                >
                  <item.Icon size={24} />
                  <span>+ {label}</span>
                </button>
              ) : href ? (
                <Link
                  href={href}
                  className={`${className}${isCreate ? ' app-tabbar__item--create' : ''}`}
                  aria-label={label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onNavigate?.(item.key)}
                >
                  <item.Icon size={24} />
                  <span>{isCreate ? `+ ${label}` : label}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  className={className}
                  aria-label={label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onNavigate?.(item.key)}
                >
                  <item.Icon size={24} />
                  <span>{label}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
