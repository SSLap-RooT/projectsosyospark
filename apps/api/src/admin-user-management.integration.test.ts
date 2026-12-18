import { registerMember } from './auth/test-register-member.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import { filter, firstValueFrom, take, timeout } from 'rxjs';
import request from 'supertest';
import { createApiApp, type CreatedApi } from './create-app.js';
import { grantEventPosting } from './posts/test-event-posting.js';
import { RealtimeService } from './realtime/realtime.service.js';
import { PremiumService } from './premium/premium.service.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `aum${randomUUID().slice(0, 8)}`;

type Agent = ReturnType<typeof request.agent>;
type User = { agent: Agent; userId: string; eventPublicId: string };

describe('admin user management integration', () => {
  let created: CreatedApi;
  let provinceId: string;
  let districtId: string;
  let counter = 0;

  beforeAll(async () => {
    const isolatedCiServices =
      process.env.CI === 'true' &&
      process.env.CI_DISPOSABLE_SERVICES === 'true' &&
      process.env.POSTGRES_DB === 'sosyospark' &&
      process.env.REDIS_HOST === '127.0.0.1' &&
      process.env.REDIS_URL === undefined;
    const isolatedLocalServices =
      process.env.POSTGRES_PORT === '15432' &&
      process.env.POSTGRES_DB?.startsWith('aum_validation_') &&
      process.env.REDIS_URL === 'redis://127.0.0.1:16379';
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DATABASE_URL !== undefined ||
      process.env.POSTGRES_HOST !== '127.0.0.1' ||
      (!isolatedCiServices && !isolatedLocalServices)
    ) {
      throw new Error(
        'Admin management integration requires NODE_ENV=test, no DATABASE_URL, loopback PostgreSQL, and explicitly disposable CI services or the isolated local validation services',
      );
    }
    created = await createApiApp(
      loadApiEnv({
        ...process.env,
        NODE_ENV: 'test',
        APP_ORIGIN: ORIGIN,
        CORS_ORIGIN: ORIGIN,
        RESEND_API_KEY: undefined,
        SESSION_COOKIE_SECURE: 'false',
        PASSWORD_ARGON2_MEMORY_KIB: '4096',
        PASSWORD_ARGON2_TIME_COST: '1',
        AUTH_RATE_LIMIT_REGISTER_IP_MAX: '5000',
        AUTH_RATE_LIMIT_LOGIN_IP_MAX: '5000',
        AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '5000',
      }),
    );
    await created.app.init();
    await seedTurkiyeLocations(created.db);
    await created.db.sql`
      insert into premium_plans (code, price_kurus, duration_days)
      values ('monthly', 9900, 30), ('yearly', 99900, 365)
      on conflict (code) do nothing
    `;
    await created.db
      .sql`insert into premium_entitlement_settings (id) values (true) on conflict (id) do nothing`;
    const [location] = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa'
      limit 1
    `;
    provinceId = location!.province_id;
    districtId = location!.district_id;
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  async function createUser(prefix: string): Promise<User> {
    counter += 1;
    const name = `${prefix}${RUN_ID}${counter}`
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, 24);
    const agent = request.agent(created.app.getHttpServer());
    const response = await registerMember(created, agent, {
      email: `${name}@example.com`,
      password: 'ValidPass12',
      username: name,
      firstName: 'Admin',
      lastName: 'Target',
      birthDate: '1990-01-15',
      hideLastName: false,
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(response.status).toBe(200);
    const [verified] = await created.db.sql<{ id: string }[]>`
      update users set email_verified_at = now() where normalized_email = ${`${name}@example.com`}
      returning id
    `;
    const login = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({
        email: `${name}@example.com`,
        password: 'ValidPass12',
      });
    expect(login.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    const posting = await grantEventPosting(created.db, {
      userId: verified!.id,
      provinceId,
      districtId,
    });
    return { agent, userId: verified!.id, eventPublicId: posting.eventPublicId };
  }

  async function role(userId: string, value: 'super_admin' | 'district_admin') {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (
        ${userId}, ${value},
        ${value === 'district_admin' ? provinceId : null},
        ${value === 'district_admin' ? districtId : null}
      )
    `;
  }

  async function createPost(user: User, body: string) {
    const response = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body,
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: user.eventPublicId,
      showInFeed: true,
    });
    expect(response.status).toBe(201);
    return response.body.post.publicId as string;
  }

  it('requires an authorized actor and preserves historical grants after actor deletion without payments', async () => {
    const premium = created.app.get(PremiumService);
    const [actor, target, unauthorized] = await created.db.sql<{ id: string }[]>`
      insert into users (email, normalized_email)
      values
        (${`actor-${RUN_ID}@example.com`}, ${`actor-${RUN_ID}@example.com`}),
        (${`recipient-${RUN_ID}@example.com`}, ${`recipient-${RUN_ID}@example.com`}),
        (${`unauthorized-${RUN_ID}@example.com`}, ${`unauthorized-${RUN_ID}@example.com`})
      returning id
    `;
    await role(actor!.id, 'super_admin');
    const [plan] = await created.db.sql<{ public_id: string }[]>`
      select public_id from premium_plans where active = true order by duration_days limit 1
    `;
    const input = { planPublicId: plan!.public_id, reason: 'Historical grant preservation' };
    for (const missingActor of [undefined, null, '', ' ']) {
      await expect(
        premium.grantByAdmin(missingActor as unknown as string, target!.id, input),
      ).rejects.toMatchObject({ status: 403 });
    }
    await expect(premium.grantByAdmin(unauthorized!.id, target!.id, input)).rejects.toMatchObject({
      status: 403,
    });
    expect(
      await created.db.sql`select id from user_premium_subscriptions where user_id = ${target!.id}`,
    ).toHaveLength(0);
    const financialCounts = () => created.db.sql`
      select
        (select count(*)::int from ledger_transactions) as ledger,
        (select count(*)::int from payment_intents) as payments
    `;
    const before = await financialCounts();
    await premium.grantByAdmin(actor!.id, target!.id, input);
    const [history] = await premium.history(target!.id);
    expect(history).toMatchObject({
      eventType: 'admin_granted',
      source: 'admin',
      planCode: expect.stringMatching(/^(monthly|yearly)$/),
    });
    expect(Date.parse(history!.expiresAt)).toBeGreaterThan(Date.parse(history!.startsAt));
    expect(history).not.toHaveProperty('grantReason');
    const [subscription] = await created.db.sql<
      {
        id: string;
        public_id: string;
        granted_by_user_id: string | null;
        purchase_ledger_transaction_id: string | null;
        grant_source: string;
        status: string;
      }[]
    >`
      select id, public_id, granted_by_user_id, purchase_ledger_transaction_id, grant_source, status
      from user_premium_subscriptions where user_id = ${target!.id}
    `;
    expect(subscription).toMatchObject({
      granted_by_user_id: actor!.id,
      purchase_ledger_transaction_id: null,
      grant_source: 'admin',
      status: 'active',
    });
    const [audit] = await created.db.sql<{ id: string; actor_user_id: string }[]>`
      select id, actor_user_id from admin_audit_events
      where action = 'premium.grant' and target_type = 'user' and target_public_id = ${target!.id}
    `;
    expect(audit?.actor_user_id).toBe(actor!.id);
    expect(await financialCounts()).toEqual(before);
    expect(
      await created.db.sql`delete from users where id = ${actor!.id} returning id`,
    ).toHaveLength(1);
    expect(
      await created.db.sql`
      select public_id, granted_by_user_id, grant_source, status
      from user_premium_subscriptions where id = ${subscription!.id}
    `,
    ).toEqual([
      {
        public_id: subscription!.public_id,
        granted_by_user_id: null,
        grant_source: 'admin',
        status: 'active',
      },
    ]);
    expect(
      await created.db.sql`
      select event_type, actor_user_id from premium_subscription_history
      where subscription_id = ${subscription!.id}
    `,
    ).toEqual([{ event_type: 'admin_granted', actor_user_id: null }]);
    expect(
      await created.db.sql`
      select actor_user_id, action, target_public_id from admin_audit_events where id = ${audit!.id}
    `,
    ).toEqual([{ actor_user_id: null, action: 'premium.grant', target_public_id: target!.id }]);
    expect((await premium.status(target!.id)).isPremium).toBe(true);
    expect(await financialCounts()).toEqual(before);
  });

  it('authorizes and persists messages, sanctions, premium, badges and paged post moderation', async () => {
    const admin = await createUser('super');
    const target = await createUser('target');
    const other = await createUser('other');
    const ordinary = await createUser('ordinary');
    await role(admin.userId, 'super_admin');
    expect(
      (
        await request(created.app.getHttpServer()).get(
          `/api/v1/admin/users/${target.userId}/management`,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/users/${target.userId}/system-messages`)
          .set('Origin', 'https://invalid.example')
          .send({ subject: 'denied', body: 'denied' })
      ).status,
    ).toBe(403);
    expect((await admin.agent.get('/api/v1/admin/users/not-a-uuid/management')).status).toBe(400);

    expect(
      (await ordinary.agent.get(`/api/v1/admin/users/${target.userId}/management`)).status,
    ).toBe(403);
    const detail = await admin.agent.get(`/api/v1/admin/users/${target.userId}/management`);
    expect(detail.status).toBe(200);
    expect(detail.body.user).toMatchObject({ publicId: target.userId, role: 'standard_user' });
    expect(JSON.stringify(detail.body)).not.toMatch(/password|token|secret/i);

    const realtime = created.app.get(RealtimeService);
    const eventPromise = firstValueFrom(
      realtime.streamFor(target.userId, provinceId).pipe(
        filter((event) => event.type === 'notification.created'),
        take(1),
        timeout(3000),
      ),
    );
    const sent = await admin.agent
      .post(`/api/v1/admin/users/${target.userId}/system-messages`)
      .set('Origin', ORIGIN)
      .send({ subject: 'Hesap bildirimi', body: '<b>Metin</b><script>bad()</script>' });
    expect(sent.status).toBe(201);
    const event = await eventPromise;
    expect(event.data).toMatchObject({ channel: 'notification', unreadCount: expect.any(Number) });
    const [messageState] = await created.db.sql<
      { messages: number; notifications: number; unread: number }[]
    >`
      select
        (select count(*)::int from system_messages where recipient_user_id = ${target.userId} and template_key = 'custom') as messages,
        (select count(*)::int from notifications where recipient_user_id = ${target.userId} and type = 'system_message') as notifications,
        (select count(*)::int from notifications where recipient_user_id = ${target.userId} and type = 'system_message' and read_at is null) as unread
    `;
    expect(messageState).toMatchObject({ messages: 1, notifications: 2, unread: 2 });
    const [customMessage] = await created.db.sql<{ public_id: string }[]>`
      select public_id from system_messages where recipient_user_id = ${target.userId} and template_key = 'custom'
    `;
    expect(
      (await other.agent.get(`/api/v1/system-messages/${customMessage!.public_id}`)).status,
    ).toBe(404);
    expect(
      (
        await other.agent
          .post(`/api/v1/system-messages/${customMessage!.public_id}/read`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);
    expect((await target.agent.get('/api/v1/notifications/unread-count')).body.unreadCount).toBe(2);
    const readEventPromise = firstValueFrom(
      realtime.streamFor(target.userId, provinceId).pipe(
        filter((event) => event.type === 'notification.unread_count_invalidated'),
        take(1),
        timeout(3000),
      ),
    );
    expect(
      (
        await target.agent
          .post(`/api/v1/system-messages/${customMessage!.public_id}/read`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(201);
    expect((await readEventPromise).data).toMatchObject({ channel: 'notification' });
    expect((await target.agent.get('/api/v1/notifications/unread-count')).body.unreadCount).toBe(1);
    expect((await other.agent.get('/api/v1/notifications/unread-count')).body.unreadCount).toBe(1);
    const notificationState = async () => created.db.sql<
      {
        public_id: string;
        template_key: string;
        read_at: string | null;
        message_read_at: string | null;
      }[]
    >`
      select n.public_id, sm.template_key, n.read_at::text, sm.read_at::text as message_read_at
      from notifications n join system_messages sm on sm.public_id = n.entity_public_id
      where n.recipient_user_id = ${target.userId} and n.type = 'system_message'
      order by sm.template_key
    `;
    const readState = await notificationState();
    expect(readState).toHaveLength(2);
    expect(readState[0]).toMatchObject({
      template_key: 'custom',
      read_at: expect.any(String),
      message_read_at: expect.any(String),
    });
    expect(readState[1]).toMatchObject({
      template_key: 'welcome',
      read_at: null,
      message_read_at: null,
    });
    expect(
      (
        await target.agent
          .post(`/api/v1/system-messages/${customMessage!.public_id}/read`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(201);
    expect(await notificationState()).toEqual(readState);
    expect((await target.agent.get('/api/v1/notifications/unread-count')).body.unreadCount).toBe(1);

    const unauthorizedBan = await ordinary.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: target.userId,
        sanctionType: 'suspension',
        reasonCode: 'other',
        adminNote: 'not allowed',
      });
    expect(unauthorizedBan.status).toBe(403);
    const selfBan = await admin.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: admin.userId,
        sanctionType: 'suspension',
        reasonCode: 'other',
        adminNote: 'self',
      });
    expect(selfBan.status).toBe(403);

    const ban = await admin.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: target.userId,
        sanctionType: 'suspension',
        reasonCode: 'other',
        adminNote: 'integration ban',
      });
    expect(ban.status).toBe(201);
    expect((await target.agent.get('/api/v1/auth/session')).status).toBe(401);
    const unban = await admin.agent
      .post(`/api/v1/admin/moderation/sanctions/${ban.body.sanction.publicId}/revoke`)
      .set('Origin', ORIGIN)
      .send({ reason: 'integration revoke' });
    expect(unban.status).toBe(201);
    expect(unban.body.sanction.status).toBe('revoked');
    expect(
      (await admin.agent.get(`/api/v1/admin/users/${target.userId}/management`)).body.user
        .accountStatus,
    ).toBe('active');

    const timedBan = await admin.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: target.userId,
        sanctionType: 'suspension',
        reasonCode: 'other',
        adminNote: 'expiry restoration',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
    expect(timedBan.status).toBe(201);
    await created.db.sql`
      update moderation_sanctions
      set starts_at = now() - interval '2 minutes', expires_at = now() - interval '1 minute'
      where public_id = ${timedBan.body.sanction.publicId}
    `;
    const expiredDetail = await admin.agent.get(`/api/v1/admin/users/${target.userId}/management`);
    expect(expiredDetail.status).toBe(200);
    expect(expiredDetail.body.user.accountStatus).toBe('active');
    expect(expiredDetail.body.user.activeSanctions).toEqual([]);

    const districtAdmin = await createUser('district');
    const protectedAdmin = await createUser('protected');
    await role(districtAdmin.userId, 'district_admin');
    await role(protectedAdmin.userId, 'super_admin');
    const protectedBan = await districtAdmin.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: protectedAdmin.userId,
        sanctionType: 'suspension',
        reasonCode: 'other',
        adminNote: 'protected',
      });
    expect(protectedBan.status).toBe(403);
    expect(
      (
        await admin.agent.post('/api/v1/admin/moderation/sanctions').set('Origin', ORIGIN).send({
          targetUserPublicId: other.userId,
          sanctionType: 'suspension',
          reasonCode: 'other',
          adminNote: 'expired',
          expiresAt: '2020-01-01T00:00:00.000Z',
        })
      ).status,
    ).toBe(400);

    const [plan] = await created.db.sql<{ public_id: string }[]>`
      select public_id from premium_plans where active = true order by duration_days asc limit 1
    `;
    const premiumGrant = await admin.agent
      .post(`/api/v1/admin/users/${other.userId}/premium`)
      .set('Origin', ORIGIN)
      .send({ planPublicId: plan!.public_id, reason: 'manual test grant' });
    expect(premiumGrant.status).toBe(201);
    const [subscription] = await created.db.sql<
      { source: string; purchase_id: string | null; status: string }[]
    >`
      select grant_source as source, purchase_ledger_transaction_id as purchase_id, status::text
      from user_premium_subscriptions where user_id = ${other.userId} and status = 'active'
    `;
    expect(subscription).toMatchObject({ source: 'admin', purchase_id: null, status: 'active' });
    expect(
      (
        await created.db
          .sql`select id from platform_role_assignments where user_id = ${other.userId}`
      ).length,
    ).toBe(0);
    expect(
      (
        await created.db
          .sql`select id from ledger_transactions where created_by_user_id = ${admin.userId}`
      ).length,
    ).toBe(0);
    expect(
      (
        await districtAdmin.agent
          .post(`/api/v1/admin/users/${other.userId}/premium`)
          .set('Origin', ORIGIN)
          .send({ planPublicId: plan!.public_id, reason: 'forbidden grant' })
      ).status,
    ).toBe(403);
    expect((await other.agent.get('/api/v1/premium/status')).body.status.isPremium).toBe(true);
    const premiumRevoke = await admin.agent
      .delete(`/api/v1/admin/users/${other.userId}/premium`)
      .set('Origin', ORIGIN)
      .send({ reason: 'manual test revoke' });
    expect(premiumRevoke.status).toBe(200);
    expect((await other.agent.get('/api/v1/premium/status')).body.status.isPremium).toBe(false);

    const [badge] = await created.db.sql<{ id: string; slug: string }[]>`
      insert into badge_definitions (
        slug, category, name_tr, name_en, name_de, description_tr, description_en,
        description_de, requirement_type, requirement_threshold
      ) values (
        ${`manual_${RUN_ID}`}, 'social', 'Test', 'Test', 'Test', 'Test', 'Test', 'Test',
        'friendship_count', 9999
      ) returning id, slug
    `;
    const badgeAssign = await admin.agent
      .post(`/api/v1/admin/users/${other.userId}/badges`)
      .set('Origin', ORIGIN)
      .send({ badgePublicId: badge!.id, reason: 'manual badge' });
    expect(badgeAssign.status).toBe(201);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/users/${other.userId}/badges`)
          .set('Origin', ORIGIN)
          .send({ badgePublicId: badge!.id })
      ).status,
    ).toBe(409);
    expect(
      (
        await admin.agent
          .delete(`/api/v1/admin/users/${other.userId}/badges/${badge!.id}`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(200);
    await created.db.sql`
      insert into user_badges (user_id, badge_id, source, reason_json)
      values (${other.userId}, ${badge!.id}, 'manual_admin', '{}'::jsonb)
    `;
    await created.db.sql`update badge_definitions set active = false where id = ${badge!.id}`;
    const inactiveBadgeDetail = await admin.agent.get(
      `/api/v1/admin/users/${other.userId}/management`,
    );
    expect(inactiveBadgeDetail.body.user.badges).toEqual(
      expect.arrayContaining([expect.objectContaining({ slug: badge!.slug })]),
    );
    expect(
      (
        await ordinary.agent
          .delete(`/api/v1/admin/users/${other.userId}/badges/${badge!.id}`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(403);
    expect(
      (
        await admin.agent
          .delete(`/api/v1/admin/users/${other.userId}/badges/${badge!.id}`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(200);
    expect(
      (await created.db.sql`select id from badge_definitions where id = ${badge!.id}`).length,
    ).toBe(1);

    const firstPost = await createPost(other, 'first managed post');
    await new Promise((resolve) => setTimeout(resolve, 5));
    const secondPost = await createPost(other, 'second managed post');
    await createPost(ordinary, 'different user post');
    const pageOne = await admin.agent.get(`/api/v1/admin/users/${other.userId}/posts?limit=1`);
    expect(pageOne.status).toBe(200);
    expect(pageOne.body.posts).toHaveLength(1);
    expect(pageOne.body.posts[0].publicId).toBe(secondPost);
    const pageTwo = await admin.agent.get(
      `/api/v1/admin/users/${other.userId}/posts?limit=1&cursor=${encodeURIComponent(pageOne.body.nextCursor as string)}`,
    );
    expect(pageTwo.body.posts[0].publicId).toBe(firstPost);
    expect(pageTwo.body.nextCursor).toBeNull();
    const invalidCursor = Buffer.from(
      JSON.stringify({ createdAt: new Date().toISOString(), publicId: '-'.repeat(36) }),
    ).toString('base64url');
    expect(
      (await admin.agent.get(`/api/v1/admin/users/${other.userId}/posts?cursor=${invalidCursor}`))
        .status,
    ).toBe(400);
    const wrongOwnerDelete = await admin.agent
      .delete(`/api/v1/admin/users/${target.userId}/posts/${firstPost}`)
      .set('Origin', ORIGIN)
      .send({ reason: 'wrong owner' });
    expect(wrongOwnerDelete.status).toBe(404);
    expect(
      (
        await ordinary.agent
          .delete(`/api/v1/admin/users/${other.userId}/posts/${firstPost}`)
          .set('Origin', ORIGIN)
          .send({ reason: 'not allowed' })
      ).status,
    ).toBe(403);
    expect(
      (
        await admin.agent
          .delete(`/api/v1/admin/users/${other.userId}/posts/${firstPost}`)
          .set('Origin', ORIGIN)
          .send({ reason: 'moderation removal' })
      ).status,
    ).toBe(200);
    const [removedPost] = await created.db.sql<{ status: string; deleted_at: Date | null }[]>`
      select status::text, deleted_at from posts where public_id = ${firstPost}
    `;
    expect(removedPost?.status).toBe('deleted');
    expect(removedPost?.deleted_at).not.toBeNull();
    expect((await other.agent.get(`/api/v1/posts/${firstPost}`)).status).toBe(404);

    const actions = await created.db.sql<{ action: string }[]>`
      select action from admin_audit_events
      where actor_user_id = ${admin.userId} and target_public_id in (${target.userId}, ${other.userId}, ${firstPost})
    `;
    expect(actions.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        'system_message.send',
        'sanction.issue',
        'premium.grant',
        'premium.revoke',
        'badge.assign',
        'badge.remove',
        'post.remove',
      ]),
    );
  });
});
