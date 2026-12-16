export type Route =
  | { name: 'friends'; incoming?: boolean; requestId?: string; requesterName?: string }
  | {
      name:
        | 'feed'
        | 'events'
        | 'messages'
        | 'notifications'
        | 'menu'
        | 'groups'
        | 'compose'
        | 'settings'
        | 'support'
        | 'explore'
        | 'search'
        | 'editProfile'
        | 'security'
        | 'appearance'
        | 'locationSettings'
        | 'organizations'
        | 'businesses'
        | 'campaigns'
        | 'campaignCodes'
        | 'saved'
        | 'calendar'
        | 'badges'
        | 'news'
        | 'pharmacies'
        | 'interests'
        | 'ownProfile'
        | 'myEvents'
        | 'tickets'
        | 'myGroups'
        | 'groupCreate'
        | 'language'
        | 'privacySettings'
        | 'accountDelete'
        | 'survey'
        | 'myShowcase'
        | 'showcaseInbox'
        | 'groupInbox'
        | 'systemInbox'
        | 'wallet'
        | 'walletTransactions'
        | 'premium'
        | 'premiumHistory'
        | 'auctions'
        | 'myBids'
        | 'myReports'
        | 'myAppeals'
        | 'governance'
        | 'myOrganizations'
        | 'organizationApply'
        | 'following'
        | 'supportTickets'
        | 'neighborhood';
    }
  | { name: 'eventManage' | 'eventCheckIn'; slug: string }
  | { name: 'groupManage'; slug: string }
  | { name: 'story'; id: string }
  | {
      name: 'ticket' | 'auction' | 'supportTicket' | 'systemMessage' | 'purchaseResult';
      id: string;
    }
  | { name: 'organizationManage'; id: string; section?: string; extra?: string[] }
  | { name: 'operator'; section?: string; extra?: string[] }
  | { name: 'legal'; page: string }
  | { name: 'city'; province: string; district?: string }
  | { name: 'passportShare'; id: string }
  | { name: 'districtQuestion'; id: string }
  | { name: 'showcaseStore'; username: string }
  | { name: 'showcaseItem' | 'showcaseConversation'; id: string }
  | { name: 'post'; id: string }
  | { name: 'eventCreate'; repeat?: string; question?: string }
  | { name: 'event'; slug: string }
  | { name: 'group'; slug: string }
  | { name: 'profile'; username: string }
  | { name: 'conversation'; id: string }
  | { name: 'groupChat'; group: string; channel: string }
  | { name: 'organization'; slug: string }
  | { name: 'campaign'; id: string }
  | { name: 'passport'; username?: string }
  | { name: 'newsArticle'; slug: string };
