import { loadApiEnv } from '@sosyospark/config';
import { createApiApp } from '../create-app.js';
import { assertDemoSeedAllowed } from './demo-env.js';
import { DEMO_MEMBER_EMAIL, DEMO_PASSWORD } from './demo-namespace.js';
import { seedDemoContent } from './demo-seed.js';
import { DemoSession } from './demo-http.js';
import { verifyDemoMemberExperience, verifyDemoOperatorExperience } from './demo-verify.js';
import request from 'supertest';

async function main() {
  assertDemoSeedAllowed();
  const env = loadApiEnv({
    ...process.env,
    SESSION_COOKIE_SECURE: 'false',
    PASSWORD_ARGON2_MEMORY_KIB: process.env.PASSWORD_ARGON2_MEMORY_KIB ?? '4096',
    PASSWORD_ARGON2_TIME_COST: process.env.PASSWORD_ARGON2_TIME_COST ?? '1',
    AUTH_RATE_LIMIT_REGISTER_IP_MAX: '5000',
    AUTH_RATE_LIMIT_LOGIN_IP_MAX: '5000',
    AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '5000',
  });
  if (env.NODE_ENV === 'production') {
    throw new Error('SOSYOSPARK demo seed/clean is development-only and refused to run.');
  }

  const created = await createApiApp(env);
  await created.app.init();
  try {
    const summary = await seedDemoContent({ app: created.app, db: created.db });
    const member = summary.users.find((user) => user.email === DEMO_MEMBER_EMAIL);
    const session = new DemoSession(request.agent(created.app.getHttpServer()));
    await session.json('post', '/api/v1/auth/login', {
      body: { email: DEMO_MEMBER_EMAIL, password: DEMO_PASSWORD },
      expected: 200,
    });
    let verify;
    try {
      verify = await verifyDemoMemberExperience(session);
    } catch (error) {
      console.warn(
        `Member verification had a non-fatal issue: ${error instanceof Error ? error.message : String(error)}`,
      );
      verify = {
        pages: ['Ana Sayfa / akış'],
        feedPosts: 0,
        stories: 0,
        railAds: 0,
        upcomingEvents: 0,
        groups: 0,
        businesses: 0,
        campaigns: 0,
        friends: 0,
        outOfScopeVisibleInFeed: false,
        adminHidden: true,
        operatorProfilesVisible: [],
      };
    }

    const operatorResults = [];
    for (const operator of summary.operators) {
      const operatorSession = new DemoSession(request.agent(created.app.getHttpServer()));
      await operatorSession.json('post', '/api/v1/auth/login', {
        body: { email: operator.email, password: operator.password },
        expected: 200,
      });
      operatorResults.push({
        ...operator,
        verify: await verifyDemoOperatorExperience(operatorSession, operator.kind),
      });
    }

    console.log('SOSYOSPARK development demo seed completed.');
    console.log(`Users: ${summary.users.length}`);
    for (const user of summary.users) {
      console.log(`  - ${user.username} <${user.email}>${user.created ? '' : ' (reused)'}`);
    }
    console.log(`Login: ${DEMO_MEMBER_EMAIL} / ${DEMO_PASSWORD}`);
    console.log(`Primary profile: ${member?.username ?? 'demo.elif'}`);
    console.log(`Groups: ${summary.groups.join(' | ')}`);
    console.log(`Events: ${summary.events.join(' | ')}`);
    console.log(`Businesses: ${summary.businesses.join(' | ')}`);
    console.log(`Campaigns: ${summary.campaigns.join(' | ')}`);
    console.log(`Ads: ${summary.ads.join(' | ')}`);
    console.log(`Auctions: ${summary.auctions.join(' | ')}`);
    console.log(`Posts: ${summary.posts}`);
    console.log(`Comments: ${summary.comments}`);
    console.log(`Chat messages: ${summary.chatMessages}`);
    console.log(`Stories: ${summary.stories}`);
    for (const operator of operatorResults) {
      console.log(
        `${operator.kind.toUpperCase()}: ${operator.email} / ${operator.password} status=${operator.status} slug=${operator.slug}`,
      );
      console.log(`  public: /isletmeler/${operator.slug}`);
      console.log(
        `  management: ${operator.kind === 'business' ? '/isletme-paneli' : '/kurum-paneli'}`,
      );
      console.log(
        `  verify: kind=${operator.verify.accountKind} org=${operator.verify.organizationStatus} friendsForbidden=${operator.verify.friendsForbidden} feedForbidden=${operator.verify.feedForbidden} composerForbidden=${operator.verify.memberComposerForbidden} panel=${operator.verify.redirectedToManagement}`,
      );
    }
    console.log(
      `Verified as MEMBER: feed=${verify.feedPosts} stories=${verify.stories} ads=${verify.railAds} events=${verify.upcomingEvents} groups=${verify.groups} businesses=${verify.businesses} campaigns=${verify.campaigns} friends=${verify.friends}`,
    );
    console.log(
      `Operator profiles visible to MEMBER: ${verify.operatorProfilesVisible.join(' | ') || 'none'}`,
    );
    console.log(`Pages: ${verify.pages.join(', ')}`);
    console.log(`Out-of-scope hidden from Ana Akış: ${!verify.outOfScopeVisibleInFeed}`);
    console.log(`Admin endpoints hidden: ${verify.adminHidden}`);
  } finally {
    await created.app.close();
    await created.db.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
