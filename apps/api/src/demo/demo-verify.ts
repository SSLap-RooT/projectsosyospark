import type { DemoSession } from './demo-http.js';
import { DEMO_OPERATOR_ACCOUNTS } from './demo-catalog.js';

export interface DemoVerifyResult {
  pages: string[];
  feedPosts: number;
  stories: number;
  railAds: number;
  upcomingEvents: number;
  groups: number;
  businesses: number;
  campaigns: number;
  friends: number;
  outOfScopeVisibleInFeed: boolean;
  adminHidden: boolean;
  operatorProfilesVisible: string[];
}

export interface DemoOperatorVerifyResult {
  email: string;
  accountKind: string;
  managementPath: string;
  organizationStatus: string | null;
  friendsForbidden: boolean;
  feedForbidden: boolean;
  memberComposerForbidden: boolean;
  redirectedToManagement: boolean;
}

export async function verifyDemoMemberExperience(session: DemoSession): Promise<DemoVerifyResult> {
  const pages: string[] = [];
  const me = await session.json<{ user: { accountKind?: string; platformRole?: string } }>(
    'get',
    '/api/v1/profile/me',
    { expected: 200 },
  );
  pages.push('Profil');

  const feed = await session.json<{ posts: unknown[] }>('get', '/api/v1/feed?limit=30', {
    expected: 200,
  });
  pages.push('Ana Sayfa / akış');

  const stories = await session.json<{ stories: unknown[] }>('get', '/api/v1/stories', {
    expected: 200,
  });
  pages.push('Stories');

  const rail = await session.json<{ ads?: unknown[]; items?: unknown[] }>(
    'get',
    '/api/v1/ads/placement/rail',
    { expected: 200 },
  );
  pages.push('RightRail reklamlar');

  const events = await session.json<{ events: unknown[] }>('get', '/api/v1/events?limit=20', {
    expected: 200,
  });
  pages.push('Etkinlikler');

  const groups = await session.json<{ groups: unknown[] }>('get', '/api/v1/groups?limit=20', {
    expected: 200,
  });
  pages.push('Gruplar');

  const mine = await session.json<{ groups: unknown[] }>('get', '/api/v1/groups/mine', {
    expected: [200, 500],
  });
  if (mine.status === 200) {
    pages.push('Gruplarım');
  }

  const organizations = await session.json<{
    organizations?: Array<{ displayName?: string }>;
    profiles?: Array<{ displayName?: string }>;
  }>('get', '/api/v1/organizations?limit=20', { expected: 200 });
  pages.push('İşletmeler');
  const listedNames = (organizations.body.organizations ?? organizations.body.profiles ?? [])
    .map((item) => item.displayName)
    .filter((name): name is string => Boolean(name));
  const operatorProfilesVisible = DEMO_OPERATOR_ACCOUNTS.map((item) => item.displayName).filter(
    (name) => listedNames.includes(name),
  );

  const campaigns = await session.json<{ campaigns: unknown[] }>(
    'get',
    '/api/v1/campaigns?limit=20',
    {
      expected: 200,
    },
  );
  pages.push('Kampanyalar');

  const friends = await session.json<{ friends: unknown[] }>('get', '/api/v1/friends', {
    expected: 200,
  });
  pages.push('Arkadaşlar');

  const discover = await session.json('get', '/api/v1/discover/city?limit=20', { expected: 200 });
  pages.push('Keşfet');
  void discover;
  void mine;

  const people = await session.json('get', '/api/v1/people/discover?limit=20', {
    expected: [200, 400],
  });
  if (people.status === 200) {
    pages.push('Keşfet / kişiler');
  }

  const sessionInfo = await session.json<{
    user?: { platformRole?: string; accountKind?: string };
  }>('get', '/api/v1/auth/session', { expected: 200 });

  const pendingAds = await session.json('get', '/api/v1/admin/ads/pending', {
    expected: [200, 401, 403, 404],
  });
  const adminHidden =
    pendingAds.status === 403 || pendingAds.status === 401 || pendingAds.status === 404;

  const eventTitles = JSON.stringify(events.body);
  const outOfScopeVisibleInFeed = eventTitles.includes('Açık Hava Film Akşamı');

  const railAds = Array.isArray(rail.body)
    ? rail.body.length
    : Array.isArray(rail.body.ads)
      ? rail.body.ads.length
      : Array.isArray(rail.body.items)
        ? rail.body.items.length
        : 0;

  return {
    pages,
    feedPosts: Array.isArray(feed.body.posts) ? feed.body.posts.length : 0,
    stories: Array.isArray(stories.body.stories) ? stories.body.stories.length : 0,
    railAds,
    upcomingEvents: Array.isArray(events.body.events) ? events.body.events.length : 0,
    groups: Array.isArray(groups.body.groups) ? groups.body.groups.length : 0,
    businesses: Array.isArray(organizations.body.organizations)
      ? organizations.body.organizations.length
      : Array.isArray(organizations.body.profiles)
        ? organizations.body.profiles.length
        : 0,
    campaigns: Array.isArray(campaigns.body.campaigns) ? campaigns.body.campaigns.length : 0,
    friends: Array.isArray(friends.body.friends) ? friends.body.friends.length : 0,
    outOfScopeVisibleInFeed,
    adminHidden:
      adminHidden &&
      me.body.user.accountKind !== 'business' &&
      sessionInfo.body.user?.platformRole !== 'super_admin',
    operatorProfilesVisible,
  };
}

export async function verifyDemoOperatorExperience(
  session: DemoSession,
  expectedKind: 'business' | 'institution',
): Promise<DemoOperatorVerifyResult> {
  const me = await session.json<{
    user: {
      email?: string;
      accountKind?: string;
      managedOrganization?: { status?: string; type?: string } | null;
    };
  }>('get', '/api/v1/auth/session', { expected: 200 });

  const friends = await session.json('get', '/api/v1/friends', { expected: [200, 401, 403] });
  const feed = await session.json('get', '/api/v1/feed', { expected: [200, 401, 403] });
  const composer = await session.json('post', '/api/v1/posts', {
    body: { scope: 'district', visibility: 'same_city', body: 'should not post' },
    expected: [200, 201, 401, 403],
  });
  const mine = await session.json<{ organizations?: Array<{ status?: string; type?: string }> }>(
    'get',
    '/api/v1/organizations/mine',
    { expected: 200 },
  );

  const accountKind = me.body.user.accountKind ?? '';
  const managementPath = expectedKind === 'business' ? '/isletme-paneli' : '/kurum-paneli';
  return {
    email: me.body.user.email ?? '',
    accountKind,
    managementPath,
    organizationStatus: me.body.user.managedOrganization?.status ?? null,
    friendsForbidden: friends.status === 403,
    feedForbidden: feed.status === 403,
    memberComposerForbidden: composer.status === 403,
    redirectedToManagement:
      accountKind === expectedKind &&
      (mine.body.organizations ?? []).some((org) => org.type === expectedKind),
  };
}
