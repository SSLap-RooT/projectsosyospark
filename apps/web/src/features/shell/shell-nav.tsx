import {
  IconBuilding,
  IconCalendar,
  IconCompass,
  IconGavel,
  IconGroups,
  IconHome,
  IconInbox,
  IconPlusCircle,
  IconMegaphone,
  IconBookmark,
  IconSettings,
  IconShield,
  IconShoppingBag,
  IconSparkle,
  IconTag,
  IconVerified,
  type IconProps,
} from '../../components/icons';
import type { ReactElement } from 'react';
import type { AuthRouteKey } from '../auth/routes';
import type { Messages } from '../locale';
import type { MobileNavKey } from './mobile-bottom-nav';

export type ShellNavKey =
  | 'home'
  | 'explore'
  | 'saved'
  | 'badges'
  | 'friends'
  | 'groups'
  | 'events'
  | 'organizations'
  | 'campaigns'
  | 'pharmacies'
  | 'publicNews'
  | 'messages'
  | 'auctions'
  | 'wallet'
  | 'premium'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'myOrganizations'
  | 'myShowcase'
  | 'admin';

export interface ShellNavItem {
  key: ShellNavKey;
  Icon: (props: IconProps) => ReactElement;
  label: (messages: Messages) => string;
  routeKey?: AuthRouteKey;
  /** Only rendered when the viewer can actually reach the section. */
  gate?: 'admin' | 'auctions';
}

/** The tab bar carries fewer destinations, so sidebar keys collapse onto it. */
export function mobileNavKeyFor(active: ShellNavKey): MobileNavKey | undefined {
  if (active === 'home') return 'home';
  if (active === 'explore' || active === 'saved') return 'explore';
  if (active === 'events') return 'events';
  if (
    active === 'profile' ||
    active === 'settings' ||
    active === 'notifications' ||
    active === 'badges'
  )
    return 'profile';
  return undefined;
}

export const primaryNav: ShellNavItem[] = [
  { key: 'home', Icon: IconHome, label: (m) => m.desktopNav.home },
  { key: 'explore', Icon: IconCompass, label: (m) => m.desktopNav.explore, routeKey: 'explore' },
  { key: 'groups', Icon: IconGroups, label: (m) => m.desktopNav.groups, routeKey: 'groups' },
  { key: 'events', Icon: IconCalendar, label: (m) => m.desktopNav.events, routeKey: 'events' },
  {
    key: 'organizations',
    Icon: IconBuilding,
    label: (m) => m.desktopNav.organizations,
    routeKey: 'organizations',
  },
  {
    key: 'campaigns',
    Icon: IconTag,
    label: (m) => m.desktopNav.campaigns,
    routeKey: 'campaigns',
  },
  {
    key: 'messages',
    Icon: IconInbox,
    label: (m) => m.desktopNav.messages,
    routeKey: 'messages',
  },
  {
    key: 'pharmacies',
    Icon: IconPlusCircle,
    label: (m) => m.desktopNav.pharmacies,
    routeKey: 'pharmacies',
  },
  {
    key: 'publicNews',
    Icon: IconMegaphone,
    label: (m) => m.desktopNav.publicNews,
    routeKey: 'publicNews',
  },
];

export const secondaryNav: ShellNavItem[] = [
  { key: 'saved', Icon: IconBookmark, label: (m) => m.desktopNav.saved, routeKey: 'saved' },
  { key: 'badges', Icon: IconVerified, label: (m) => m.social.badgesTitle, routeKey: 'badges' },
  {
    key: 'myShowcase',
    Icon: IconShoppingBag,
    label: (m) => m.showcase.myShowcase,
    routeKey: 'myShowcase',
  },
  { key: 'premium', Icon: IconSparkle, label: (m) => m.desktopNav.premium, routeKey: 'premium' },
  {
    key: 'settings',
    Icon: IconSettings,
    label: (m) => m.desktopNav.settings,
    routeKey: 'security',
  },
];

export const manageNav: ShellNavItem[] = [
  {
    key: 'auctions',
    Icon: IconGavel,
    label: (m) => m.desktopNav.auctions,
    routeKey: 'auctions',
    gate: 'auctions',
  },
  {
    key: 'admin',
    Icon: IconShield,
    label: (m) => m.shell.adminConsole,
    routeKey: 'adminDashboard',
    gate: 'admin',
  },
];
