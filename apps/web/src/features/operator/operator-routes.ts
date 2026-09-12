import type { Locale } from '../locale';
import { authPath, messagesTabPath, organizationPath, type AuthRouteKey } from '../auth/routes';

export type OperatorKind = 'business' | 'institution';

export type OperatorSection =
  | 'home'
  | 'profile'
  | 'posts'
  | 'announcements'
  | 'menu'
  | 'facilities'
  | 'gallery'
  | 'campaigns'
  | 'ads'
  | 'auctions'
  | 'hosting'
  | 'wallet'
  | 'staff'
  | 'events'
  | 'messages'
  | 'notifications'
  | 'settings';

export type OperatorView = { section: OperatorSection; extra: string[] } | null;

export type OperatorSettingsSection =
  'general' | 'account' | 'notifications' | 'security' | 'language';

export const OPERATOR_SETTINGS_SECTIONS: OperatorSettingsSection[] = [
  'general',
  'account',
  'notifications',
  'security',
  'language',
];

const SECTION_SEGMENT: Record<Locale, Record<Exclude<OperatorSection, 'home'>, string>> = {
  tr: {
    profile: 'profil',
    posts: 'gonderiler',
    announcements: 'duyurular',
    menu: 'menu',
    facilities: 'imkanlar',
    gallery: 'galeri',
    campaigns: 'kampanyalar',
    ads: 'reklamlar',
    auctions: 'ihaleler',
    hosting: 'ev-sahipligi-firsatlari',
    wallet: 'cuzdan',
    staff: 'personel',
    events: 'etkinlikler',
    messages: 'mesajlar',
    notifications: 'bildirimler',
    settings: 'ayarlar',
  },
  en: {
    profile: 'profile',
    posts: 'posts',
    announcements: 'announcements',
    menu: 'menu',
    facilities: 'facilities',
    gallery: 'gallery',
    campaigns: 'campaigns',
    ads: 'ads',
    auctions: 'auctions',
    hosting: 'hosting-opportunities',
    wallet: 'wallet',
    staff: 'staff',
    events: 'events',
    messages: 'messages',
    notifications: 'notifications',
    settings: 'settings',
  },
  de: {
    profile: 'profil',
    posts: 'beitraege',
    announcements: 'mitteilungen',
    menu: 'speisekarte',
    facilities: 'ausstattung',
    gallery: 'galerie',
    campaigns: 'kampagnen',
    ads: 'anzeigen',
    auctions: 'ausschreibungen',
    hosting: 'gastgebermoeglichkeiten',
    wallet: 'wallet',
    staff: 'personal',
    events: 'veranstaltungen',
    messages: 'nachrichten',
    notifications: 'benachrichtigungen',
    settings: 'einstellungen',
  },
};

const NESTED_SEGMENT: Record<
  Locale,
  {
    adsCreate: string;
    campaignRedeem: string;
    auctionBids: string;
  }
> = {
  tr: { adsCreate: 'olustur', campaignRedeem: 'kod', auctionBids: 'tekliflerim' },
  en: { adsCreate: 'create', campaignRedeem: 'redeem', auctionBids: 'my-bids' },
  de: { adsCreate: 'erstellen', campaignRedeem: 'einloesen', auctionBids: 'meine-angebote' },
};

const SETTINGS_SEGMENT: Record<Locale, Record<OperatorSettingsSection, string>> = {
  tr: {
    general: 'genel',
    account: 'hesap',
    notifications: 'bildirimler',
    security: 'guvenlik',
    language: 'dil',
  },
  en: {
    general: 'general',
    account: 'account',
    notifications: 'notifications',
    security: 'security',
    language: 'language',
  },
  de: {
    general: 'allgemein',
    account: 'konto',
    notifications: 'benachrichtigungen',
    security: 'sicherheit',
    language: 'sprache',
  },
};

const SEGMENT_TO_SECTION: Record<string, OperatorSection> = Object.fromEntries(
  (['tr', 'en', 'de'] as Locale[]).flatMap((locale) =>
    Object.entries(SECTION_SEGMENT[locale]).map(([section, segment]) => [segment, section]),
  ),
) as Record<string, OperatorSection>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function operatorPanelRoot(locale: Locale, kind: OperatorKind): string {
  return authPath(locale, kind === 'business' ? 'businessPanel' : 'institutionPanel');
}

export function operatorSectionPath(
  locale: Locale,
  kind: OperatorKind,
  section: OperatorSection,
): string {
  const root = operatorPanelRoot(locale, kind);
  if (section === 'home') return root;
  return `${root}/${SECTION_SEGMENT[locale][section]}`;
}

export function operatorNestedPath(
  locale: Locale,
  kind: OperatorKind,
  section: Exclude<OperatorSection, 'home'>,
  extra: string,
): string {
  return `${operatorSectionPath(locale, kind, section)}/${extra}`;
}

export function operatorAdsCreatePath(locale: Locale, kind: OperatorKind): string {
  return operatorNestedPath(locale, kind, 'ads', NESTED_SEGMENT[locale].adsCreate);
}

export function operatorAdDetailPath(
  locale: Locale,
  kind: OperatorKind,
  campaignPublicId: string,
): string {
  return operatorNestedPath(locale, kind, 'ads', campaignPublicId);
}

export function operatorCampaignRedeemPath(locale: Locale, kind: OperatorKind): string {
  return operatorNestedPath(locale, kind, 'campaigns', NESTED_SEGMENT[locale].campaignRedeem);
}

export function operatorAuctionBidsPath(locale: Locale, kind: OperatorKind): string {
  return operatorNestedPath(locale, kind, 'auctions', NESTED_SEGMENT[locale].auctionBids);
}

export function operatorAuctionDetailPath(
  locale: Locale,
  kind: OperatorKind,
  auctionPublicId: string,
): string {
  return operatorNestedPath(locale, kind, 'auctions', auctionPublicId);
}

export function operatorSystemMessagePath(
  locale: Locale,
  kind: OperatorKind,
  messagePublicId: string,
): string {
  return operatorNestedPath(locale, kind, 'messages', messagePublicId);
}

export function operatorSettingsPath(
  locale: Locale,
  kind: OperatorKind,
  section: OperatorSettingsSection = 'general',
): string {
  return operatorNestedPath(locale, kind, 'settings', SETTINGS_SEGMENT[locale][section]);
}

export function parseOperatorSettingsSection(
  locale: Locale,
  extra: string[],
): OperatorSettingsSection | null {
  if (extra.length === 0) return 'general';
  if (extra.length !== 1) return null;
  const segment = extra[0];
  const match = (
    Object.entries(SETTINGS_SEGMENT[locale]) as Array<[OperatorSettingsSection, string]>
  ).find(([, value]) => value === segment);
  return match?.[0] ?? null;
}

function memberSystemInboxBase(locale: Locale): string {
  if (locale === 'en') return '/en/messages';
  if (locale === 'de') return '/de/nachrichten';
  return '/mesajlar';
}

/**
 * Maps member-only URLs that operators still hit (legacy links, system-message
 * hrefs, settings TabNav) onto the equivalent panel route. Unmapped member
 * paths return null so the caller can send the account to its panel home.
 */
export function operatorPathForMemberRoute(
  locale: Locale,
  kind: OperatorKind,
  returnPath: string,
): string | null {
  const pathname = (returnPath.split('?')[0] ?? returnPath).replace(/\/+$/, '') || '/';

  if (pathname === authPath(locale, 'messages') || pathname === messagesTabPath(locale, 'system')) {
    return operatorSectionPath(locale, kind, 'messages');
  }

  const inboxBase = memberSystemInboxBase(locale);
  if (pathname.startsWith(`${inboxBase}/`)) {
    const id = pathname.slice(inboxBase.length + 1);
    if (UUID_RE.test(id)) {
      return operatorSystemMessagePath(locale, kind, id);
    }
  }

  const settingsPairs: Array<[AuthRouteKey, OperatorSettingsSection]> = [
    ['security', 'security'],
    ['notificationSettings', 'notifications'],
    ['languageSettings', 'language'],
    ['appearanceSettings', 'general'],
    ['profileEdit', 'account'],
    ['locationSettings', 'general'],
  ];
  for (const [key, section] of settingsPairs) {
    if (pathname === authPath(locale, key)) {
      return operatorSettingsPath(locale, kind, section);
    }
  }
  return null;
}

export function parseOperatorRoute(segments: string[] | undefined): OperatorView {
  const raw = segments?.[0];
  if (!raw) return { section: 'home', extra: [] };
  const section = SEGMENT_TO_SECTION[raw];
  if (!section) return null;
  return { section, extra: segments?.slice(1) ?? [] };
}

/** @deprecated use parseOperatorRoute */
export function parseOperatorSection(segments: string[] | undefined): OperatorSection {
  return parseOperatorRoute(segments)?.section ?? 'home';
}

export function isAdsCreateExtra(locale: Locale, extra: string[]): boolean {
  return extra[0] === NESTED_SEGMENT[locale].adsCreate && extra.length === 1;
}

export function isCampaignRedeemExtra(locale: Locale, extra: string[]): boolean {
  return extra[0] === NESTED_SEGMENT[locale].campaignRedeem && extra.length === 1;
}

export function isAuctionBidsExtra(locale: Locale, extra: string[]): boolean {
  return extra[0] === NESTED_SEGMENT[locale].auctionBids && extra.length === 1;
}

export function isUuidExtra(extra: string[]): extra is [string] {
  return extra.length === 1 && UUID_RE.test(extra[0] ?? '');
}

export function operatorNav(kind: OperatorKind): OperatorSection[] {
  if (kind === 'business') {
    return [
      'home',
      'profile',
      'posts',
      'announcements',
      'menu',
      'facilities',
      'gallery',
      'campaigns',
      'ads',
      'auctions',
      'hosting',
      'wallet',
      'staff',
      'messages',
      'notifications',
      'settings',
    ];
  }
  return ['home', 'profile', 'events', 'messages', 'notifications', 'settings'];
}

export function isOperatorSectionAllowed(kind: OperatorKind, section: OperatorSection): boolean {
  return operatorNav(kind).includes(section);
}

export function requiresActiveOrganization(section: OperatorSection): boolean {
  return (
    section === 'posts' ||
    section === 'announcements' ||
    section === 'menu' ||
    section === 'facilities' ||
    section === 'gallery' ||
    section === 'campaigns' ||
    section === 'ads' ||
    section === 'auctions' ||
    section === 'hosting' ||
    section === 'wallet' ||
    section === 'staff' ||
    section === 'events'
  );
}

export function operatorPublicProfilePath(locale: Locale, slug: string): string {
  return organizationPath(locale, slug);
}
