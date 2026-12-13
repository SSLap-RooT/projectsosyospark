import type { Route } from './routes';
import { featureCopy } from './feature-copy';
import * as webPaths from './reference-api/paths';
import type { Locale } from './route-locale';

const simple: Record<string, Route> = {
  onboardingLocation: { name: 'locationSettings' },
  onboardingInterests: { name: 'interests' },
  profile: { name: 'ownProfile' },
  profileEdit: { name: 'editProfile' },
  interestSettings: { name: 'interests' },
  badges: { name: 'badges' },
  security: { name: 'security' },
  locationSettings: { name: 'locationSettings' },
  notificationSettings: { name: 'settings' },
  languageSettings: { name: 'language' },
  appearanceSettings: { name: 'appearance' },
  myReports: { name: 'myReports' },
  myAppeals: { name: 'myAppeals' },
  friends: { name: 'friends' },
  friendRequests: { name: 'friends', incoming: true },
  groups: { name: 'groups' },
  createGroup: { name: 'groupCreate' },
  myGroups: { name: 'myGroups' },
  organizations: { name: 'organizations' },
  organizationApply: { name: 'organizationApply' },
  myOrganizations: { name: 'myOrganizations' },
  campaigns: { name: 'campaigns' },
  pharmacies: { name: 'pharmacies' },
  publicNews: { name: 'news' },
  campaignCodes: { name: 'campaignCodes' },
  explore: { name: 'explore' },
  saved: { name: 'saved' },
  calendar: { name: 'calendar' },
  messages: { name: 'messages' },
  followingOrganizations: { name: 'following' },
  premium: { name: 'premium' },
  premiumHistory: { name: 'premiumHistory' },
  notifications: { name: 'notifications' },
  wallet: { name: 'wallet' },
  walletTransactions: { name: 'walletTransactions' },
  walletTopUp: { name: 'wallet' },
  walletBankTransfer: { name: 'wallet' },
  auctions: { name: 'auctions' },
  myBids: { name: 'myBids' },
  events: { name: 'events' },
  createEvent: { name: 'eventCreate' },
  myEvents: { name: 'myEvents' },
  tickets: { name: 'tickets' },
  governance: { name: 'governance' },
  communityApplications: { name: 'governance' },
  myShowcase: { name: 'myShowcase' },
  showcaseConversations: { name: 'showcaseInbox' },
};

export function routeFromWebUrl(value: string, origin = 'https://sosyospark.com'): Route | null {
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  if (
    url.origin !== new URL(origin).origin ||
    url.username ||
    url.password ||
    url.protocol !== 'https:'
  )
    return null;
  let segments: string[];
  try {
    segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  if (
    segments.some(
      (part) => !part || part.includes('/') || part.includes('\\') || part === '..' || part === '.',
    )
  )
    return null;
  const path = `/${segments.join('/')}`;
  if (path === '/') return { name: 'feed' };
  for (const paths of Object.values(featureCopy.paths))
    for (const [key, candidate] of Object.entries(paths))
      if (candidate === path && simple[key]) return simple[key]!;
  if (
    [
      'gizlilik',
      'cerez-politikasi',
      'hakkimizda',
      'teslimat-ve-iade',
      'mesafeli-satis-sozlesmesi',
    ].includes(segments[0] ?? '')
  )
    return { name: 'legal', page: segments[0]! };
  const language: Locale =
    segments[0] === 'en' || segments[0] === 'de' ? (segments[0] as Locale) : 'tr';
  const localeSegments = language === 'tr' ? segments : segments.slice(1);
  const [first, second, third, fourth] = localeSegments;
  if (!first) return { name: 'feed' };
  if (['yonetim', 'admin', 'verwaltung', 'api'].includes(first)) return null;
  const paths = featureCopy.paths[language];
  const suffix = (base: string) =>
    path.startsWith(base + '/') ? path.slice(base.length + 1).split('/') : null;
  const member = suffix(webPaths.publicUserPath(language, '__user__').replace('/__user__', ''));
  if (member && member.length <= 3 && member[0]) {
    if (['vitrin', 'showcase', 'schaufenster'].includes(member[1] ?? ''))
      return member[2]
        ? { name: 'showcaseItem', id: member[2] }
        : { name: 'showcaseStore', username: member[0] };
    if (member[1] === 'pasaport') return { name: 'passport', username: member[0] };
    if (member.length === 1) return { name: 'profile', username: member[0] };
  }
  const event = suffix(paths.events);
  if (event && event.length <= 2 && event[0]) {
    if (path === webPaths.eventManagePath(language, event[0]))
      return { name: 'eventManage', slug: event[0] };
    if (path === webPaths.eventCheckInPath(language, event[0]))
      return { name: 'eventCheckIn', slug: event[0] };
    if (event.length === 1) return { name: 'event', slug: event[0] };
  }
  const group = suffix(paths.groups);
  if (group && group[0]) {
    if (path === webPaths.groupManagePath(language, group[0]))
      return { name: 'groupManage', slug: group[0] };
    if (path === webPaths.groupChatPath(language, group[0], group[2] ?? 'genel'))
      return { name: 'groupChat', group: group[0], channel: group[2] ?? 'genel' };
    if (group.length === 1) return { name: 'group', slug: group[0] };
  }
  const organization =
    suffix(paths.organizations) ?? (language === 'tr' ? suffix('/kuruluslar') : null);
  if (organization?.length === 1 && organization[0])
    return { name: 'organization', slug: organization[0] };
  for (const [make, name] of [
    [webPaths.postPath, 'post'],
    [webPaths.storyPath, 'story'],
    [webPaths.ticketPath, 'ticket'],
    [webPaths.auctionPath, 'auction'],
    [webPaths.campaignPath, 'campaign'],
  ] as const) {
    const parts = suffix(make(language, '__id__').replace('/__id__', ''));
    if (parts?.length === 1 && parts[0]) return { name, id: parts[0] };
  }
  const news = suffix(paths.publicNews);
  if (news?.length === 1 && news[0]) return { name: 'newsArticle', slug: news[0] };
  const managed = suffix(paths.myOrganizations);
  if (managed && managed[0] && managed.length <= 4)
    return {
      name: 'organizationManage',
      id: managed[0],
      section: managed[1],
      extra: managed.slice(2),
    };
  for (const root of [paths.businessPanel, paths.institutionPanel]) {
    if (path === root) return { name: 'operator', section: 'home' };
    const operator = suffix(root);
    if (operator) return { name: 'operator', section: operator[0], extra: operator.slice(1) };
  }
  const messages = suffix(paths.messages);
  if (messages && messages[0]) {
    if (path === webPaths.messagesTabPath(language, 'groups')) return { name: 'groupInbox' };
    if (path === webPaths.messagesTabPath(language, 'system')) return { name: 'systemInbox' };
    const dm = suffix(webPaths.conversationPath(language, '__id__').replace('/__id__', ''));
    if (dm?.length === 1 && dm[0]) return { name: 'conversation', id: dm[0] };
    const showcase = suffix(paths.showcaseConversations);
    if (showcase?.length === 1 && showcase[0])
      return { name: 'showcaseConversation', id: showcase[0] };
    if (messages.length === 1) return { name: 'systemMessage', id: messages[0] };
  }
  if (path === '/pasaport') return { name: 'passport' };
  if (first === 'passport' && second === 'share' && third && localeSegments.length === 3)
    return { name: 'passportShare', id: third };
  if (['sehir', 'city', 'stadt'].includes(first) && second && localeSegments.length <= 3)
    return { name: 'city', province: second, ...(third ? { district: third } : {}) };
  if (
    ['ilcenin-sorusu', 'district-question', 'bezirksfrage'].includes(first) &&
    second &&
    localeSegments.length === 2
  )
    return { name: 'districtQuestion', id: second };
  if (['mahallem', 'neighborhood', 'nachbarschaft'].includes(first) && localeSegments.length === 1)
    return { name: 'neighborhood' };
  if (path === '/yardim' || path === '/en/help' || path === '/de/hilfe')
    return { name: 'supportTickets' };
  if (path === '/satin-al/sonuc') {
    const id = url.searchParams.get('paymentIntent');
    return id ? { name: 'purchaseResult', id } : null;
  }
  if (path === '/kuruluslar') return { name: 'organizations' };
  // The geographic member-home URL always loads the authenticated viewer's permitted feed.
  if (
    localeSegments.length === 2 &&
    /^[a-z0-9-]+$/.test(first) &&
    /^[a-z0-9-]+$/.test(second!) &&
    ![
      'ayarlar',
      'settings',
      'einstellungen',
      'hesap',
      'account',
      'profil',
      'profile',
      'onboarding',
      'kayit',
      'register',
      'registrieren',
      'sifre-sifirla',
      'giris',
    ].includes(first)
  )
    return { name: 'feed' };
  return null;
}
