import { isLocale, type Locale } from '../locale';

export type AuthRouteKey =
  | 'login'
  | 'forgotPassword'
  | 'resetPassword'
  | 'emailVerification'
  | 'register'
  | 'registerMember'
  | 'registerBusiness'
  | 'registerInstitution'
  | 'profile'
  | 'profileEdit'
  | 'security'
  | 'locationSettings'
  | 'notificationSettings'
  | 'languageSettings'
  | 'appearanceSettings'
  | 'myReports'
  | 'myAppeals'
  | 'onboardingLocation'
  | 'friends'
  | 'friendRequests'
  | 'groups'
  | 'createGroup'
  | 'myGroups'
  | 'organizations'
  | 'organizationApply'
  | 'myOrganizations'
  | 'campaigns'
  | 'campaignCodes'
  | 'explore'
  | 'saved'
  | 'calendar'
  | 'messages'
  | 'followingOrganizations'
  | 'premium'
  | 'premiumHistory'
  | 'notifications'
  | 'wallet'
  | 'walletTransactions'
  | 'walletTopUp'
  | 'walletBankTransfer'
  | 'auctions'
  | 'myBids'
  | 'organizationAds'
  | 'organizationAdCreate'
  | 'organizationCampaigns'
  | 'organizationRedeem'
  | 'adminAds'
  | 'adminCampaigns'
  | 'adminDashboard'
  | 'adminUsers'
  | 'adminLocationChanges'
  | 'adminOrganizations'
  | 'adminGroups'
  | 'adminGroupCategories'
  | 'adminEventCategories'
  | 'adminEvents'
  | 'adminHosting'
  | 'adminAuctions'
  | 'adminPremium'
  | 'adminFinance'
  | 'adminReports'
  | 'adminSanctions'
  | 'adminAppeals'
  | 'adminAudit'
  | 'events'
  | 'createEvent'
  | 'myEvents'
  | 'tickets'
  | 'businessPanel'
  | 'institutionPanel'
  | 'communityApplications'
  | 'onboardingInterests'
  | 'adminCommunityApplications'
  | 'adminCommunityGroup'
  | 'adminCommunityProvince'
  | 'adminCommunityDistrict'
  | 'adminBusinesses'
  | 'adminInstitutions'
  | 'adminBadges'
  | 'adminSurvey'
  | 'adminFinanceEft'
  | 'adminFinanceProviders'
  | 'adminSystemMessages'
  | 'adminChatRules'
  | 'myShowcase'
  | 'showcaseConversations';

const AUTH_PATHS: Record<Locale, Record<AuthRouteKey, string>> = {
  tr: {
    login: '/giris',
    forgotPassword: '/sifremi-unuttum',
    resetPassword: '/sifre-sifirla',
    emailVerification: '/eposta-dogrula',
    register: '/kayit',
    registerMember: '/kayit/uye',
    registerBusiness: '/kayit/isletme',
    registerInstitution: '/kayit/kurum',
    profile: '/profil',
    profileEdit: '/profil/duzenle',
    security: '/ayarlar/guvenlik',
    locationSettings: '/ayarlar/konum',
    notificationSettings: '/ayarlar/bildirimler',
    languageSettings: '/ayarlar/dil',
    appearanceSettings: '/ayarlar/gorunum',
    myReports: '/hesap/sikayetlerim',
    myAppeals: '/hesap/itirazlar',
    onboardingLocation: '/onboarding/konum',
    friends: '/arkadaslar',
    friendRequests: '/arkadaslik-istekleri',
    groups: '/gruplar',
    createGroup: '/gruplar/olustur',
    myGroups: '/gruplarim',
    organizations: '/isletmeler',
    organizationApply: '/kurulus-basvurusu',
    myOrganizations: '/kuruluslarim',
    campaigns: '/kampanyalar',
    campaignCodes: '/kampanyalar/kodlarim',
    explore: '/kesfet',
    saved: '/kaydedilenler',
    calendar: '/takvimim',
    messages: '/mesajlar',
    followingOrganizations: '/takip-ettiklerim',
    premium: '/premium',
    premiumHistory: '/premium/gecmis',
    notifications: '/bildirimler',
    wallet: '/cuzdan',
    walletTransactions: '/cuzdan/islemler',
    walletTopUp: '/cuzdan/bakiye-yukle',
    walletBankTransfer: '/cuzdan/havale-bildirimi',
    auctions: '/ihaleler',
    myBids: '/ihalelerim',
    organizationAds: '/kuruluslarim/:publicId/reklamlar',
    organizationAdCreate: '/kuruluslarim/:publicId/reklamlar/olustur',
    organizationCampaigns: '/kuruluslarim/:publicId/kampanyalar',
    organizationRedeem: '/kuruluslarim/:publicId/kampanyalar/kullan',
    adminAds: '/yonetim/reklamlar',
    adminCampaigns: '/yonetim/kampanyalar',
    adminDashboard: '/yonetim',
    adminUsers: '/yonetim/kullanicilar',
    adminLocationChanges: '/yonetim/konum-degisikligi-talepleri',
    adminOrganizations: '/yonetim/kuruluslar',
    adminGroups: '/yonetim/gruplar',
    adminGroupCategories: '/yonetim/grup-kategorileri',
    adminEventCategories: '/yonetim/etkinlik-kategorileri',
    adminEvents: '/yonetim/etkinlikler',
    adminHosting: '/yonetim/ev-sahipligi',
    adminAuctions: '/yonetim/ihaleler',
    adminPremium: '/yonetim/premium',
    adminFinance: '/yonetim/finans',
    adminReports: '/yonetim/sikayetler',
    adminSanctions: '/yonetim/yaptirimlar',
    adminAppeals: '/yonetim/itirazlar',
    adminAudit: '/yonetim/audit',
    communityApplications: '/yonetici-basvurulari',
    onboardingInterests: '/onboarding/ilgi-alanlari',
    adminCommunityApplications: '/yonetim/yonetici-basvurulari',
    adminCommunityGroup: '/yonetim/yonetici-basvurulari/grup',
    adminCommunityProvince: '/yonetim/yonetici-basvurulari/il',
    adminCommunityDistrict: '/yonetim/yonetici-basvurulari/ilce',
    adminBusinesses: '/yonetim/isletmeler',
    adminInstitutions: '/yonetim/kurumlar',
    adminBadges: '/yonetim/rozetler',
    adminSurvey: '/yonetim/ilgi-alanlari',
    adminFinanceEft: '/yonetim/finans/eft',
    adminFinanceProviders: '/yonetim/finans/odeme-saglayicilari',
    adminSystemMessages: '/yonetim/sistem-mesajlari',
    adminChatRules: '/yonetim/moderasyon/sohbet-kurallari',
    events: '/etkinlikler',
    createEvent: '/etkinlikler/olustur',
    myEvents: '/etkinliklerim',
    tickets: '/biletlerim',
    businessPanel: '/isletme-paneli',
    institutionPanel: '/kurum-paneli',
    myShowcase: '/hesap/vitrinim',
    showcaseConversations: '/mesajlar/vitrin',
  },
  en: {
    login: '/en/login',
    forgotPassword: '/en/forgot-password',
    resetPassword: '/en/reset-password',
    emailVerification: '/eposta-dogrula',
    register: '/en/register',
    registerMember: '/en/register/member',
    registerBusiness: '/en/register/business',
    registerInstitution: '/en/register/institution',
    profile: '/en/profile',
    profileEdit: '/en/profile/edit',
    security: '/en/settings/security',
    locationSettings: '/en/settings/location',
    notificationSettings: '/en/settings/notifications',
    languageSettings: '/en/settings/language',
    appearanceSettings: '/en/settings/appearance',
    myReports: '/en/account/reports',
    myAppeals: '/en/account/appeals',
    onboardingLocation: '/en/onboarding/location',
    friends: '/en/friends',
    friendRequests: '/en/friend-requests',
    groups: '/en/groups',
    createGroup: '/en/groups/create',
    myGroups: '/en/my-groups',
    organizations: '/en/organizations',
    organizationApply: '/en/organization-application',
    myOrganizations: '/en/my-organizations',
    campaigns: '/en/campaigns',
    campaignCodes: '/en/campaigns/my-codes',
    explore: '/en/explore',
    saved: '/en/saved',
    calendar: '/en/calendar',
    messages: '/en/messages',
    followingOrganizations: '/en/following-organizations',
    premium: '/en/premium',
    premiumHistory: '/en/premium/history',
    notifications: '/en/notifications',
    wallet: '/en/wallet',
    walletTransactions: '/en/wallet/transactions',
    walletTopUp: '/en/wallet/top-up',
    walletBankTransfer: '/en/wallet/bank-transfer',
    auctions: '/en/auctions',
    myBids: '/en/my-bids',
    organizationAds: '/en/my-organizations/:publicId/ads',
    organizationAdCreate: '/en/my-organizations/:publicId/ads/create',
    organizationCampaigns: '/en/my-organizations/:publicId/campaigns',
    organizationRedeem: '/en/my-organizations/:publicId/campaigns/redeem',
    adminAds: '/en/admin/ads',
    adminCampaigns: '/en/admin/campaigns',
    adminDashboard: '/en/admin',
    adminUsers: '/en/admin/users',
    adminLocationChanges: '/en/admin/location-change-requests',
    adminOrganizations: '/en/admin/organizations',
    adminGroups: '/en/admin/groups',
    adminGroupCategories: '/en/admin/group-categories',
    adminEventCategories: '/en/admin/event-categories',
    adminEvents: '/en/admin/events',
    adminHosting: '/en/admin/event-hosting',
    adminAuctions: '/en/admin/auctions',
    adminPremium: '/en/admin/premium',
    adminFinance: '/en/admin/finance',
    adminReports: '/en/admin/reports',
    adminSanctions: '/en/admin/sanctions',
    adminAppeals: '/en/admin/appeals',
    adminAudit: '/en/admin/audit',
    communityApplications: '/en/governance-applications',
    onboardingInterests: '/en/onboarding/interests',
    adminCommunityApplications: '/en/admin/governance-applications',
    adminCommunityGroup: '/en/admin/governance-applications/groups',
    adminCommunityProvince: '/en/admin/governance-applications/provinces',
    adminCommunityDistrict: '/en/admin/governance-applications/districts',
    adminBusinesses: '/en/admin/businesses',
    adminInstitutions: '/en/admin/institutions',
    adminBadges: '/en/admin/badges',
    adminSurvey: '/en/admin/interests',
    adminFinanceEft: '/en/admin/finance/eft',
    adminFinanceProviders: '/en/admin/finance/payment-providers',
    adminSystemMessages: '/en/admin/system-messages',
    adminChatRules: '/en/admin/moderation/chat-rules',
    events: '/en/events',
    createEvent: '/en/events/create',
    myEvents: '/en/my-events',
    tickets: '/en/tickets',
    businessPanel: '/en/business-panel',
    institutionPanel: '/en/institution-panel',
    myShowcase: '/en/account/showcase',
    showcaseConversations: '/en/messages/showcase',
  },
  de: {
    login: '/de/anmelden',
    forgotPassword: '/de/passwort-vergessen',
    resetPassword: '/de/passwort-zuruecksetzen',
    emailVerification: '/eposta-dogrula',
    register: '/de/registrieren',
    registerMember: '/de/registrieren/mitglied',
    registerBusiness: '/de/registrieren/unternehmen',
    registerInstitution: '/de/registrieren/institution',
    profile: '/de/profil',
    profileEdit: '/de/profil/bearbeiten',
    security: '/de/einstellungen/sicherheit',
    locationSettings: '/de/einstellungen/standort',
    notificationSettings: '/de/einstellungen/benachrichtigungen',
    languageSettings: '/de/einstellungen/sprache',
    appearanceSettings: '/de/einstellungen/erscheinungsbild',
    myReports: '/de/konto/meldungen',
    myAppeals: '/de/konto/einspruecke',
    onboardingLocation: '/de/onboarding/standort',
    friends: '/de/freunde',
    friendRequests: '/de/freundschaftsanfragen',
    groups: '/de/gruppen',
    createGroup: '/de/gruppen/erstellen',
    myGroups: '/de/meine-gruppen',
    organizations: '/de/organisationen',
    organizationApply: '/de/organisationsantrag',
    myOrganizations: '/de/meine-organisationen',
    campaigns: '/de/kampagnen',
    campaignCodes: '/de/kampagnen/meine-codes',
    explore: '/de/entdecken',
    saved: '/de/gespeichert',
    calendar: '/de/kalender',
    messages: '/de/nachrichten',
    followingOrganizations: '/de/gefolgt',
    premium: '/de/premium',
    premiumHistory: '/de/premium/verlauf',
    notifications: '/de/benachrichtigungen',
    wallet: '/de/wallet',
    walletTransactions: '/de/wallet/transaktionen',
    walletTopUp: '/de/wallet/aufladen',
    walletBankTransfer: '/de/wallet/bankueberweisung',
    auctions: '/de/ausschreibungen',
    myBids: '/de/meine-angebote',
    organizationAds: '/de/meine-organisationen/:publicId/anzeigen',
    organizationAdCreate: '/de/meine-organisationen/:publicId/anzeigen/erstellen',
    organizationCampaigns: '/de/meine-organisationen/:publicId/kampagnen',
    organizationRedeem: '/de/meine-organisationen/:publicId/kampagnen/einloesen',
    adminAds: '/de/admin/anzeigen',
    adminCampaigns: '/de/admin/kampagnen',
    adminDashboard: '/de/admin',
    adminUsers: '/de/admin/benutzer',
    adminLocationChanges: '/de/admin/standortaenderungsantraege',
    adminOrganizations: '/de/admin/organisationen',
    adminGroups: '/de/admin/gruppen',
    adminGroupCategories: '/de/admin/gruppenkategorien',
    adminEventCategories: '/de/admin/veranstaltungskategorien',
    adminEvents: '/de/admin/veranstaltungen',
    adminHosting: '/de/admin/gastgeberverwaltung',
    adminAuctions: '/de/admin/ausschreibungen',
    adminPremium: '/de/admin/premium',
    adminFinance: '/de/admin/finanzen',
    adminReports: '/de/admin/meldungen',
    adminSanctions: '/de/admin/sanktionen',
    adminAppeals: '/de/admin/einsprueche',
    adminAudit: '/de/admin/audit',
    communityApplications: '/de/verwaltung-bewerbungen',
    onboardingInterests: '/de/onboarding/interessen',
    adminCommunityApplications: '/de/admin/verwaltung-bewerbungen',
    adminCommunityGroup: '/de/admin/verwaltung-bewerbungen/gruppen',
    adminCommunityProvince: '/de/admin/verwaltung-bewerbungen/provinzen',
    adminCommunityDistrict: '/de/admin/verwaltung-bewerbungen/bezirke',
    adminBusinesses: '/de/admin/unternehmen',
    adminInstitutions: '/de/admin/institutionen',
    adminBadges: '/de/admin/abzeichen',
    adminSurvey: '/de/admin/interessen',
    adminFinanceEft: '/de/admin/finanzen/eft',
    adminFinanceProviders: '/de/admin/finanzen/zahlungsanbieter',
    adminSystemMessages: '/de/admin/systemnachrichten',
    adminChatRules: '/de/admin/moderation/chat-regeln',
    events: '/de/veranstaltungen',
    createEvent: '/de/veranstaltungen/erstellen',
    myEvents: '/de/meine-veranstaltungen',
    tickets: '/de/tickets',
    businessPanel: '/de/unternehmensbereich',
    institutionPanel: '/de/institutionsbereich',
    myShowcase: '/de/konto/schaufenster',
    showcaseConversations: '/de/nachrichten/schaufenster',
  },
};

const PUBLIC_KEYS: AuthRouteKey[] = [
  'login',
  'forgotPassword',
  'resetPassword',
  'emailVerification',
  'register',
  'registerMember',
  'registerBusiness',
  'registerInstitution',
];
const PROTECTED_KEYS: AuthRouteKey[] = [
  'profile',
  'profileEdit',
  'security',
  'locationSettings',
  'notificationSettings',
  'languageSettings',
  'appearanceSettings',
  'myReports',
  'myAppeals',
  'onboardingLocation',
  'friends',
  'friendRequests',
  'groups',
  'createGroup',
  'myGroups',
  'organizations',
  'organizationApply',
  'myOrganizations',
  'campaigns',
  'campaignCodes',
  'explore',
  'saved',
  'calendar',
  'messages',
  'followingOrganizations',
  'premium',
  'premiumHistory',
  'notifications',
  'wallet',
  'walletTransactions',
  'walletTopUp',
  'walletBankTransfer',
  'auctions',
  'myBids',
  'organizationAds',
  'organizationAdCreate',
  'organizationCampaigns',
  'organizationRedeem',
  'adminAds',
  'adminCampaigns',
  'adminDashboard',
  'adminUsers',
  'adminLocationChanges',
  'adminOrganizations',
  'adminGroups',
  'adminGroupCategories',
  'adminEventCategories',
  'adminEvents',
  'adminHosting',
  'adminAuctions',
  'adminPremium',
  'adminFinance',
  'adminReports',
  'adminSanctions',
  'adminAppeals',
  'adminAudit',
  'communityApplications',
  'onboardingInterests',
  'adminCommunityApplications',
  'adminCommunityGroup',
  'adminCommunityProvince',
  'adminCommunityDistrict',
  'adminBusinesses',
  'adminInstitutions',
  'adminBadges',
  'adminSurvey',
  'adminFinanceEft',
  'adminFinanceProviders',
  'adminSystemMessages',
  'adminChatRules',
  'events',
  'createEvent',
  'myEvents',
  'tickets',
  'businessPanel',
  'institutionPanel',
  'myShowcase',
  'showcaseConversations',
];

function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function authPath(locale: Locale, key: AuthRouteKey): string {
  return AUTH_PATHS[locale][key];
}

export function publicUserPath(locale: Locale, username: string): string {
  const encoded = encodeURIComponent(username);
  if (locale === 'en') return `/en/user/${encoded}`;
  if (locale === 'de') return `/de/benutzer/${encoded}`;
  return `/kullanici/${encoded}`;
}

export function showcaseItemPath(locale: Locale, username: string, publicId: string): string {
  const encodedUser = encodeURIComponent(username);
  const encodedId = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/user/${encodedUser}/showcase/${encodedId}`;
  if (locale === 'de') return `/de/benutzer/${encodedUser}/schaufenster/${encodedId}`;
  return `/kullanici/${encodedUser}/vitrin/${encodedId}`;
}

export function myShowcasePath(locale: Locale): string {
  return authPath(locale, 'myShowcase');
}

export function showcaseConversationsPath(locale: Locale, conversationPublicId?: string): string {
  const base = authPath(locale, 'showcaseConversations');
  if (conversationPublicId) {
    return `${base}/${encodeURIComponent(conversationPublicId)}`;
  }
  return base;
}

export function groupPath(locale: Locale, slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (locale === 'en') return `/en/groups/${encoded}`;
  if (locale === 'de') return `/de/gruppen/${encoded}`;
  return `/gruplar/${encoded}`;
}

export function groupManagePath(locale: Locale, slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (locale === 'en') return `/en/groups/${encoded}/manage`;
  if (locale === 'de') return `/de/gruppen/${encoded}/verwalten`;
  return `/gruplar/${encoded}/yonet`;
}

export function organizationPath(locale: Locale, slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (locale === 'en') return `/en/organizations/${encoded}`;
  if (locale === 'de') return `/de/organisationen/${encoded}`;
  return `/isletmeler/${encoded}`;
}

export function organizationManagePath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/my-organizations/${encoded}/manage`;
  if (locale === 'de') return `/de/meine-organisationen/${encoded}/verwalten`;
  return `/kuruluslarim/${encoded}/yonet`;
}

export function organizationWalletPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/my-organizations/${encoded}/wallet`;
  if (locale === 'de') return `/de/meine-organisationen/${encoded}/wallet`;
  return `/kuruluslarim/${encoded}/cuzdan`;
}

export function organizationAdsPath(locale: Locale, publicId: string): string {
  return authPath(locale, 'organizationAds').replace(':publicId', encodeURIComponent(publicId));
}

export function organizationAdCreatePath(locale: Locale, publicId: string): string {
  return authPath(locale, 'organizationAdCreate').replace(
    ':publicId',
    encodeURIComponent(publicId),
  );
}

export function organizationCampaignsPath(locale: Locale, publicId: string): string {
  return authPath(locale, 'organizationCampaigns').replace(
    ':publicId',
    encodeURIComponent(publicId),
  );
}

export function organizationRedeemPath(locale: Locale, publicId: string): string {
  return authPath(locale, 'organizationRedeem').replace(':publicId', encodeURIComponent(publicId));
}

export function campaignPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/campaigns/${encoded}`;
  if (locale === 'de') return `/de/kampagnen/${encoded}`;
  return `/kampanyalar/${encoded}`;
}

export function systemMessagePath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/messages/${encoded}`;
  if (locale === 'de') return `/de/nachrichten/${encoded}`;
  return `/mesajlar/${encoded}`;
}

export function conversationPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/messages/chat/${encoded}`;
  if (locale === 'de') return `/de/nachrichten/chat/${encoded}`;
  return `/mesajlar/sohbet/${encoded}`;
}

export function messagesTabPath(locale: Locale, tab: 'dm' | 'groups' | 'system'): string {
  if (tab === 'dm') return authPath(locale, 'messages');
  if (locale === 'en') return tab === 'groups' ? '/en/messages/groups' : '/en/messages/system';
  if (locale === 'de')
    return tab === 'groups' ? '/de/nachrichten/gruppen' : '/de/nachrichten/system';
  return tab === 'groups' ? '/mesajlar/gruplar' : '/mesajlar/sistem';
}

export function groupChatPath(locale: Locale, slug: string, channel = 'genel'): string {
  const encoded = encodeURIComponent(slug);
  const channelPart = channel === 'genel' ? '' : `/${encodeURIComponent(channel)}`;
  if (locale === 'en') return `/en/groups/${encoded}/chat${channelPart}`;
  if (locale === 'de') return `/de/gruppen/${encoded}/chat${channelPart}`;
  return `/gruplar/${encoded}/sohbet${channelPart}`;
}

export function eventPath(locale: Locale, slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (locale === 'en') return `/en/events/${encoded}`;
  if (locale === 'de') return `/de/veranstaltungen/${encoded}`;
  return `/etkinlikler/${encoded}`;
}

export function eventManagePath(locale: Locale, slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (locale === 'en') return `/en/events/${encoded}/manage`;
  if (locale === 'de') return `/de/veranstaltungen/${encoded}/verwalten`;
  return `/etkinlikler/${encoded}/yonet`;
}

export function eventCheckInPath(locale: Locale, slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (locale === 'en') return `/en/events/${encoded}/check-in`;
  if (locale === 'de') return `/de/veranstaltungen/${encoded}/check-in`;
  return `/etkinlikler/${encoded}/check-in`;
}

export function ticketPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/tickets/${encoded}`;
  if (locale === 'de') return `/de/tickets/${encoded}`;
  return `/biletler/${encoded}`;
}

export function storyPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/stories/${encoded}`;
  if (locale === 'de') return `/de/geschichten/${encoded}`;
  return `/hikayeler/${encoded}`;
}

export function postPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/posts/${encoded}`;
  if (locale === 'de') return `/de/beitraege/${encoded}`;
  return `/gonderi/${encoded}`;
}

export function auctionPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/auctions/${encoded}`;
  if (locale === 'de') return `/de/ausschreibungen/${encoded}`;
  return `/ihaleler/${encoded}`;
}

export function adminAuctionPath(locale: Locale, publicId: string): string {
  const encoded = encodeURIComponent(publicId);
  if (locale === 'en') return `/en/admin/auctions/${encoded}`;
  if (locale === 'de') return `/de/admin/ausschreibungen/${encoded}`;
  return `/yonetim/ihaleler/${encoded}`;
}

export function localeFromPathname(pathname: string): Locale {
  const normalized = normalizePathname(pathname);
  const segment = normalized.split('/').filter(Boolean)[0];
  if (segment && isLocale(segment) && segment !== 'tr') {
    return segment;
  }
  return 'tr';
}

export function isAuthPublicPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return PUBLIC_KEYS.some((key) =>
    (Object.keys(AUTH_PATHS) as Locale[]).some((locale) => AUTH_PATHS[locale][key] === normalized),
  );
}

export function isProtectedPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return PROTECTED_KEYS.some((key) =>
    (Object.keys(AUTH_PATHS) as Locale[]).some((locale) => AUTH_PATHS[locale][key] === normalized),
  );
}

/**
 * Same-origin relative path only — mirrors backend open-redirect rules.
 */
export function sanitizeReturnUrl(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) {
    return fallback;
  }

  const value = raw.trim();
  if (!value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }
  if (value.includes('\\') || value.includes('\0')) {
    return fallback;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    return fallback;
  }

  try {
    const parsed = new URL(value, 'http://sosyospark.local');
    if (parsed.origin !== 'http://sosyospark.local') {
      return fallback;
    }
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (!path.startsWith('/') || path.startsWith('//')) {
      return fallback;
    }
    return path;
  } catch {
    return fallback;
  }
}
