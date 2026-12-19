import type { ReactElement } from 'react';
import type { SessionUser } from '@sosyospark/contracts';
import {
  IconBuilding,
  IconCalendar,
  IconChart,
  IconFlag,
  IconGavel,
  IconGroups,
  IconHome,
  IconInbox,
  IconList,
  IconMapPin,
  IconMegaphone,
  IconScale,
  IconShield,
  IconSparkle,
  IconTag,
  IconUsers,
  IconWallet,
} from '../../components/icons';
import type { AdminRoute } from './admin-path';
import type { Locale } from '../locale';

export type AdminNavKey =
  | 'dashboard'
  | 'activity'
  | 'users'
  | 'locationChanges'
  | 'organizations'
  | 'businesses'
  | 'institutions'
  | 'communityGroup'
  | 'communityProvince'
  | 'communityDistrict'
  | 'groups'
  | 'groupCategories'
  | 'events'
  | 'eventCategories'
  | 'hosting'
  | 'auctions'
  | 'ads'
  | 'campaigns'
  | 'premium'
  | 'finance'
  | 'financeEft'
  | 'financePayments'
  | 'financeProviders'
  | 'badges'
  | 'survey'
  | 'news'
  | 'systemMessages'
  | 'contact'
  | 'reports'
  | 'sanctions'
  | 'appeals'
  | 'audit'
  | 'suspicious'
  | 'chatRules';

export interface AdminNavItem {
  key: AdminNavKey;
  route: AdminRoute;
  icon: ReactElement;
  /** Finance and global config stay super-admin only. */
  superAdminOnly?: boolean;
}

export interface AdminLabels {
  console: string;
  tag: string;
  backToApp: string;
  skipToContent: string;
  sections: {
    overview: string;
    applications: string;
    groups: string;
    events: string;
    commerce: string;
    finance: string;
    content: string;
    moderation: string;
  };
  nav: Record<AdminNavKey, string>;
}

export const ADMIN_NAV_GROUPS: {
  caption: keyof AdminLabels['sections'];
  items: AdminNavItem[];
}[] = [
  {
    caption: 'overview',
    items: [
      { key: 'dashboard', route: 'adminDashboard', icon: <IconHome /> },
      { key: 'users', route: 'adminUsers', icon: <IconUsers /> },
      { key: 'locationChanges', route: 'adminLocationChanges', icon: <IconMapPin /> },
    ],
  },
  {
    caption: 'applications',
    items: [
      { key: 'businesses', route: 'adminBusinesses', icon: <IconBuilding /> },
      { key: 'institutions', route: 'adminInstitutions', icon: <IconBuilding /> },
      { key: 'communityGroup', route: 'adminCommunityGroup', icon: <IconGroups /> },
      { key: 'communityProvince', route: 'adminCommunityProvince', icon: <IconUsers /> },
      { key: 'communityDistrict', route: 'adminCommunityDistrict', icon: <IconUsers /> },
    ],
  },
  {
    caption: 'groups',
    items: [
      { key: 'groups', route: 'adminGroups', icon: <IconGroups /> },
      { key: 'groupCategories', route: 'adminGroupCategories', icon: <IconList /> },
    ],
  },
  {
    caption: 'events',
    items: [
      { key: 'events', route: 'adminEvents', icon: <IconCalendar /> },
      { key: 'eventCategories', route: 'adminEventCategories', icon: <IconList /> },
      { key: 'hosting', route: 'adminHosting', icon: <IconGavel /> },
    ],
  },
  {
    caption: 'commerce',
    items: [
      { key: 'campaigns', route: 'adminCampaigns', icon: <IconTag /> },
      { key: 'ads', route: 'adminAds', icon: <IconMegaphone /> },
      { key: 'auctions', route: 'adminAuctions', icon: <IconGavel /> },
      { key: 'premium', route: 'adminPremium', icon: <IconSparkle />, superAdminOnly: true },
    ],
  },
  {
    caption: 'finance',
    items: [
      { key: 'finance', route: 'adminFinance', icon: <IconWallet />, superAdminOnly: true },
      { key: 'financeEft', route: 'adminFinanceEft', icon: <IconWallet />, superAdminOnly: true },
      {
        key: 'financePayments',
        route: 'adminPayments',
        icon: <IconWallet />,
        superAdminOnly: true,
      },
      {
        key: 'financeProviders',
        route: 'adminFinanceProviders',
        icon: <IconWallet />,
        superAdminOnly: true,
      },
    ],
  },
  {
    caption: 'content',
    items: [
      { key: 'badges', route: 'adminBadges', icon: <IconSparkle /> },
      { key: 'survey', route: 'adminSurvey', icon: <IconList /> },
      { key: 'news', route: 'adminNews', icon: <IconMegaphone /> },
      {
        key: 'systemMessages',
        route: 'adminSystemMessages',
        icon: <IconInbox />,
        superAdminOnly: true,
      },
      {
        key: 'contact',
        route: 'adminContact',
        icon: <IconInbox />,
        superAdminOnly: true,
      },
    ],
  },
  {
    caption: 'moderation',
    items: [
      { key: 'reports', route: 'adminReports', icon: <IconFlag /> },
      { key: 'sanctions', route: 'adminSanctions', icon: <IconScale /> },
      { key: 'appeals', route: 'adminAppeals', icon: <IconList /> },
      { key: 'chatRules', route: 'adminChatRules', icon: <IconShield /> },
      { key: 'audit', route: 'adminAudit', icon: <IconChart /> },
      { key: 'activity', route: 'adminActivity', icon: <IconUsers />, superAdminOnly: true },
      {
        key: 'suspicious',
        route: 'adminSuspicious',
        icon: <IconShield />,
        superAdminOnly: true,
      },
    ],
  },
];

const SUPER_ADMIN_ONLY_NAV_KEYS = new Set<AdminNavKey>(
  ADMIN_NAV_GROUPS.flatMap((group) =>
    group.items.filter((item) => item.superAdminOnly).map((item) => item.key),
  ),
);

/**
 * Menüde gizlenen bir sayfaya doğrudan URL ile erişimi engellemek için
 * AdminShell bu kontrolü kullanır. Kaynak tek yerdir: nav tanımı.
 */
export function isSuperAdminOnlyNavKey(key: AdminNavKey): boolean {
  return SUPER_ADMIN_ONLY_NAV_KEYS.has(key);
}

const LABELS: Record<Locale, AdminLabels> = {
  tr: {
    console: 'SosyoSpark Yönetim',
    tag: 'Yönetim',
    backToApp: 'Uygulamaya dön',
    skipToContent: 'İçeriğe geç',
    sections: {
      overview: 'Genel',
      applications: 'Başvurular',
      groups: 'Gruplar',
      events: 'Etkinlikler',
      commerce: 'Ticaret',
      finance: 'Finans',
      content: 'İçerik',
      moderation: 'Moderasyon',
    },
    nav: {
      dashboard: 'Panel',
      users: 'Kullanıcılar',
      locationChanges: 'Konum Değişikliği Talepleri',
      organizations: 'Kuruluşlar',
      businesses: 'İşletmeler',
      institutions: 'Kurumlar',
      communityGroup: 'Grup Yöneticileri',
      communityProvince: 'İl Yöneticileri',
      communityDistrict: 'İlçe Yöneticileri',
      groups: 'Gruplar',
      groupCategories: 'Grup Kategorileri',
      events: 'Etkinlikler',
      eventCategories: 'Etkinlik Kategorileri',
      hosting: 'Ev Sahipliği',
      auctions: 'İhaleler',
      ads: 'Reklamlar',
      campaigns: 'Kampanyalar',
      premium: 'Premium',
      finance: 'İşlemler',
      financeEft: 'EFT',
      financePayments: 'Yapılan Ödemeler',
      financeProviders: 'Ödeme sağlayıcıları',
      badges: 'Rozetler',
      survey: 'İlgi Alanları',
      news: 'Yerel Haberler',
      systemMessages: 'Sistem Mesajları',
      contact: 'Destek Talepleri',
      reports: 'Şikâyetler',
      sanctions: 'Yaptırımlar',
      appeals: 'İtirazlar',
      chatRules: 'Sohbet Kuralları',
      audit: 'Güvenlik ve denetim',
      activity: 'Yönetici Aktiviteleri',
      suspicious: 'Şüpheli İşlemler',
    },
  },
  en: {
    console: 'SosyoSpark Admin',
    tag: 'Admin',
    backToApp: 'Back to app',
    skipToContent: 'Skip to content',
    sections: {
      overview: 'Overview',
      applications: 'Applications',
      groups: 'Groups',
      events: 'Events',
      commerce: 'Commerce',
      finance: 'Finance',
      content: 'Content',
      moderation: 'Moderation',
    },
    nav: {
      dashboard: 'Dashboard',
      users: 'Users',
      locationChanges: 'Location Change Requests',
      organizations: 'Organizations',
      businesses: 'Businesses',
      institutions: 'Institutions',
      communityGroup: 'Group managers',
      communityProvince: 'Province managers',
      communityDistrict: 'District managers',
      groups: 'Groups',
      groupCategories: 'Group categories',
      events: 'Events',
      eventCategories: 'Event categories',
      hosting: 'Event hosting',
      auctions: 'Auctions',
      ads: 'Ads',
      campaigns: 'Campaigns',
      premium: 'Premium',
      finance: 'Transactions',
      financeEft: 'Transfers',
      financePayments: 'Payments',
      financeProviders: 'Providers',
      badges: 'Badges',
      survey: 'Interests',
      news: 'Local News',
      systemMessages: 'System messages',
      contact: 'Support tickets',
      reports: 'Reports',
      sanctions: 'Sanctions',
      appeals: 'Appeals',
      chatRules: 'Chat rules',
      audit: 'Audit',
      activity: 'Manager activity',
      suspicious: 'Suspicious Activity',
    },
  },
  de: {
    console: 'SosyoSpark Verwaltung',
    tag: 'Admin',
    backToApp: 'Zurück zur App',
    skipToContent: 'Zum Inhalt springen',
    sections: {
      overview: 'Übersicht',
      applications: 'Bewerbungen',
      groups: 'Gruppen',
      events: 'Veranstaltungen',
      commerce: 'Handel',
      finance: 'Finanzen',
      content: 'Inhalte',
      moderation: 'Moderation',
    },
    nav: {
      dashboard: 'Dashboard',
      users: 'Benutzer',
      locationChanges: 'Standortänderungsanträge',
      organizations: 'Organisationen',
      businesses: 'Unternehmen',
      institutions: 'Institutionen',
      communityGroup: 'Gruppenverwalter',
      communityProvince: 'Provinzverwalter',
      communityDistrict: 'Bezirksverwalter',
      groups: 'Gruppen',
      groupCategories: 'Gruppenkategorien',
      events: 'Veranstaltungen',
      eventCategories: 'Veranstaltungskategorien',
      hosting: 'Gastgeberverwaltung',
      auctions: 'Ausschreibungen',
      ads: 'Anzeigen',
      campaigns: 'Kampagnen',
      premium: 'Premium',
      finance: 'Buchungen',
      financeEft: 'Überweisungen',
      financePayments: 'Zahlungen',
      financeProviders: 'Anbieter',
      badges: 'Abzeichen',
      survey: 'Interessen',
      news: 'Lokale Nachrichten',
      systemMessages: 'Systemnachrichten',
      contact: 'Supportanfragen',
      reports: 'Meldungen',
      sanctions: 'Sanktionen',
      appeals: 'Einsprüche',
      chatRules: 'Chat-Regeln',
      audit: 'Audit',
      activity: 'Verwalteraktivitäten',
      suspicious: 'Verdächtige Vorgänge',
    },
  },
};

export function adminLabels(locale: Locale): AdminLabels {
  return LABELS[locale];
}

export function visibleAdminNavGroups(user: Pick<SessionUser, 'platformRole'>) {
  const isSuper = user.platformRole === 'super_admin';
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.superAdminOnly || isSuper),
  })).filter((group) => group.items.length > 0);
}

export function isPlatformAdmin(user: Pick<SessionUser, 'platformRole'>) {
  return user.platformRole !== 'standard_user';
}
