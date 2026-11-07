import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { BADGE_ICON_MAX_EDGE } from '../badges/badge-icon-image.js';
import { BadgesService } from '../badges/badges.service.js';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `sec${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}${RUN_ID}${userCounter}`
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 20)
    .toLowerCase();
}

function registerBody(prefix: string) {
  const username = nextId(prefix);
  return {
    email: `${username}@example.com`,
    password: 'ValidPass12',
    username,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

describe('API social expansion phase C', () => {
  let created: CreatedApi;
  let badges: BadgesService;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '2000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '2000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '2000',
    });
    created = await createApiApp(env);
    await created.app.init();
    badges = created.app.get(BadgesService);
    await seedTurkiyeLocations(created.db);

    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug = 'muratpasa')
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id;
        muratpasaDistrictId = row.district_id;
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id;
        konakDistrictId = row.district_id;
      }
    }
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function addCheckIn(userId: string, withCheckIn: boolean): Promise<void> {
    const stamp = `${RUN_ID}${randomUUID().slice(0, 8)}`.toLowerCase();
    const startsAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const endsAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const category = (
      await created.db.sql<{ id: string }[]>`
        select id from event_categories where active = true limit 1
      `
    )[0];
    if (!category) throw new Error('missing event category');
    const event = (
      await created.db.sql<{ id: string }[]>`
        insert into events (
          slug, title, description, category_id, organizer_type, organizer_user_id,
          province_id, district_id, scope, status, is_free, capacity, confirmed_count,
          starts_at, ends_at, registration_deadline, venue_name, published_at
        )
        values (
          ${`badge-${stamp}`}, ${`Badge ${stamp}`}, 'Badge fixture',
          ${category.id}, 'user', ${userId}, ${antalyaProvinceId}, ${muratpasaDistrictId}, 'district',
          'published', true, 20, 1, ${startsAt}, ${endsAt}, ${startsAt},
          'Venue', now()
        )
        returning id
      `
    )[0];
    if (!event) throw new Error('event insert failed');
    const participation = (
      await created.db.sql<{ id: string }[]>`
        insert into event_participations (
          event_id, user_id, status, joined_at, confirmed_at, checked_in_at
        )
        values (
          ${event.id}, ${userId},
          ${withCheckIn ? 'checked_in' : 'confirmed'},
          now(), now(), ${withCheckIn ? new Date().toISOString() : null}
        )
        returning id
      `
    )[0];
    if (!participation) throw new Error('participation insert failed');
    if (!withCheckIn) return;
    const ticket = (
      await created.db.sql<{ id: string }[]>`
        insert into event_tickets (event_id, participation_id, token_hash, issued_at, expires_at, used_at)
        values (${event.id}, ${participation.id}, ${`tok-${stamp}`}, now(), ${endsAt}, now())
        returning id
      `
    )[0];
    const session = (
      await created.db.sql<{ id: string }[]>`
        insert into event_check_in_sessions (event_id, opened_by_user_id, opened_at, closes_at)
        values (${event.id}, ${userId}, now(), ${endsAt})
        returning id
      `
    )[0];
    if (!ticket || !session) throw new Error('ticket/session insert failed');
    await created.db.sql`
      insert into event_check_ins (
        event_id, participation_id, ticket_id, check_in_session_id, checked_in_by_user_id, checked_in_at
      )
      values (${event.id}, ${participation.id}, ${ticket.id}, ${session.id}, ${userId}, now())
    `;
  }

  async function createActiveOrg(
    owner: SignedInUser,
    type: 'business' | 'institution' = 'business',
  ) {
    const slug = `ann-${RUN_ID}-${randomUUID().slice(0, 8)}`.toLowerCase();
    const org = (
      await created.db.sql<{ id: string; public_id: string }[]>`
        insert into organizations (type, legal_name, status, owner_user_id, approved_at)
        values (${type}, ${`Org ${slug}`}, 'active', ${owner.userId}, now())
        returning id, public_id
      `
    )[0];
    if (!org) throw new Error('org insert failed');
    await created.db.sql`
      insert into organization_profiles (
        organization_id, slug, display_name, province_id, district_id, status, approved_at
      )
      values (
        ${org.id}, ${slug}, ${`Display ${slug}`}, ${antalyaProvinceId}, ${muratpasaDistrictId},
        'active', now()
      )
    `;
    await created.db.sql`
      insert into organization_memberships (
        organization_id, user_id, role, status, approved_at
      )
      values (${org.id}, ${owner.userId}, 'owner', 'active', now())
    `;
    return { publicId: org.public_id, slug };
  }

  it('awards event badges only after check-in and does not duplicate', async () => {
    const member = await signedInAt('bdg');
    await addCheckIn(member.userId, false);
    await badges.evaluateAfterCheckIn(member.userId);
    const before = await member.agent.get(`/api/v1/users/${member.username}`);
    expect(before.status).toBe(200);
    const beforeSlugs = (before.body.user.badges as Array<{ slug: string }>).map((row) => row.slug);
    expect(beforeSlugs).not.toContain('first_event');

    await addCheckIn(member.userId, true);
    await badges.evaluateAfterCheckIn(member.userId);
    await badges.evaluateAfterCheckIn(member.userId);
    const after = await member.agent.get(`/api/v1/users/${member.username}`);
    expect(after.status).toBe(200);
    const slugs = (after.body.user.badges as Array<{ slug: string }>).map((row) => row.slug);
    expect(slugs.filter((slug) => slug === 'first_event')).toHaveLength(1);
    const count = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count from user_badges ub
        join badge_definitions b on b.id = ub.badge_id
        where ub.user_id = ${member.userId} and b.slug = 'first_event'
      `
    )[0];
    expect(Number(count?.count ?? 0)).toBe(1);
  });

  it('awards first friendship from a real accept', async () => {
    const a = await signedInAt('frda');
    const b = await signedInAt('frdb');
    const requestResponse = await a.agent
      .post(`/api/v1/users/${b.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(requestResponse.status).toBe(201);
    const accepted = await b.agent
      .post(`/api/v1/friend-requests/${requestResponse.body.request.publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(accepted.status).toBe(200);
    const profileA = await a.agent.get(`/api/v1/users/${a.username}`);
    const profileB = await b.agent.get(`/api/v1/users/${b.username}`);
    expect(
      profileA.body.user.badges.some((row: { slug: string }) => row.slug === 'first_friendship'),
    ).toBe(true);
    expect(
      profileB.body.user.badges.some((row: { slug: string }) => row.slug === 'first_friendship'),
    ).toBe(true);
  });

  it('keeps announcements private until published and scoped by ViewerScope', async () => {
    const owner = await signedInAt('aown');
    const neighbor = await signedInAt('anbr');
    const outsider = await signedInAt('aout', izmirProvinceId, konakDistrictId);
    const org = await createActiveOrg(owner, 'institution');

    const createdDraft = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/announcements`)
      .set('Origin', ORIGIN)
      .send({ title: 'Yeni şube', body: 'Muratpaşa şubemiz açıldı.' });
    expect(createdDraft.status).toBe(201);
    expect(createdDraft.body.announcement.status).toBe('draft');

    const publicDraft = await neighbor.agent.get(`/api/v1/organizations/${org.slug}/announcements`);
    expect(publicDraft.status).toBe(200);
    expect(publicDraft.body.announcements).toHaveLength(0);

    const outsiderPublic = await outsider.agent.get(
      `/api/v1/organizations/${org.slug}/announcements`,
    );
    expect(outsiderPublic.status).toBe(404);

    const strangerCreate = await neighbor.agent
      .post(`/api/v1/organizations/${org.publicId}/announcements`)
      .set('Origin', ORIGIN)
      .send({ title: 'Yetkisiz', body: 'Bu duyuru oluşmamalı.' });
    expect(strangerCreate.status).toBe(404);

    const published = await owner.agent
      .post(
        `/api/v1/organizations/${org.publicId}/announcements/${createdDraft.body.announcement.publicId}/publish`,
      )
      .set('Origin', ORIGIN);
    expect(published.status).toBe(201);
    expect(published.body.announcement.status).toBe('published');

    const publicLive = await neighbor.agent.get(`/api/v1/organizations/${org.slug}/announcements`);
    expect(publicLive.status).toBe(200);
    expect(publicLive.body.announcements).toHaveLength(1);
    expect(publicLive.body.announcements[0].title).toBe('Yeni şube');
    expect(publicLive.headers['cache-control']).toContain('no-store');
  });

  it('lets admins define structured badge requirements and awards them without duplicates', async () => {
    const admin = await signedInAt('bdgadm');
    const member = await signedInAt('bdgmem');
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, active)
      values (${admin.userId}, 'super_admin', true)
    `;

    const forbidden = await member.agent
      .post('/api/v1/admin/badges')
      .set('Origin', ORIGIN)
      .send({
        slug: `ten_events_custom_${RUN_ID}`.slice(0, 40).toLowerCase(),
        category: 'event',
        name: { tr: 'On etkinlik', en: 'Ten events', de: 'Zehn Events' },
        description: { tr: 'On etkinlik', en: 'Ten events', de: 'Zehn Events' },
        requirementType: 'event_attendance_count',
        requirementThreshold: 2,
      });
    expect(forbidden.status).toBe(403);

    const createdBadge = await admin.agent
      .post('/api/v1/admin/badges')
      .set('Origin', ORIGIN)
      .send({
        slug: `two_events_${RUN_ID}`.replace(/[^a-z0-9_]/g, '').slice(0, 40),
        category: 'event',
        name: { tr: 'İki etkinlik', en: 'Two events', de: 'Zwei Events' },
        description: {
          tr: 'İki etkinliğe katıldın.',
          en: 'You attended two events.',
          de: 'Du hast zwei Events besucht.',
        },
        requirementType: 'event_attendance_count',
        requirementThreshold: 2,
      });
    expect(createdBadge.status).toBe(201);
    const slug = createdBadge.body.badge.slug as string;

    await addCheckIn(member.userId, true);
    await badges.evaluateAfterCheckIn(member.userId);
    const afterOne = await member.agent.get(`/api/v1/users/${member.username}`);
    expect(
      (afterOne.body.user.badges as Array<{ slug: string }>).some((row) => row.slug === slug),
    ).toBe(false);

    await addCheckIn(member.userId, true);
    await badges.evaluateAfterCheckIn(member.userId);
    await badges.evaluateAfterCheckIn(member.userId);
    const afterTwo = await member.agent.get(`/api/v1/users/${member.username}`);
    expect(
      (afterTwo.body.user.badges as Array<{ slug: string }>).filter((row) => row.slug === slug),
    ).toHaveLength(1);

    const rows = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from user_badges ub
      join badge_definitions bd on bd.id = ub.badge_id
      where ub.user_id = ${member.userId} and bd.slug = ${slug}
    `;
    expect(Number(rows[0]?.count ?? 0)).toBe(1);
  });

  it('lets an admin create a condition-free badge and assign it manually', async () => {
    const admin = await signedInAt('bmanadm');
    const member = await signedInAt('bmanmem');
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, active)
      values (${admin.userId}, 'super_admin', true)
    `;

    // Koşulsuz rozet: eşik gönderilmez, sunucu 1 yazar.
    const createdBadge = await admin.agent
      .post('/api/v1/admin/badges')
      .set('Origin', ORIGIN)
      .send({
        slug: `free_badge_${RUN_ID}`.replace(/[^a-z0-9_]/g, '').slice(0, 40),
        category: 'community',
        name: { tr: 'Özel rozet', en: 'Custom badge', de: 'Eigenes Abzeichen' },
        description: {
          tr: 'Yönetim tarafından verildi.',
          en: 'Granted by the administration.',
          de: 'Von der Verwaltung vergeben.',
        },
        requirementType: 'manual_assignment',
      });
    expect(createdBadge.status).toBe(201);
    expect(createdBadge.body.badge).toMatchObject({
      requirementType: 'manual_assignment',
      requirementThreshold: 1,
    });
    const publicId = createdBadge.body.badge.publicId as string;
    const slug = createdBadge.body.badge.slug as string;

    const assigned = await admin.agent
      .post(`/api/v1/admin/users/${member.userId}/badges`)
      .set('Origin', ORIGIN)
      .send({ badgePublicId: publicId, reason: 'Topluluk katkısı' });
    expect(assigned.status).toBe(201);
    expect((assigned.body.badges as Array<{ slug: string }>).map((row) => row.slug)).toContain(
      slug,
    );

    // Otomatik yenileme koşulsuz rozeti ne geri alır ne de ikinci kez yazar.
    await badges.evaluateAfterCheckIn(member.userId);
    const rows = await created.db.sql<{ count: string; source: string }[]>`
      select count(*)::text as count, min(ub.source) as source
      from user_badges ub
      join badge_definitions bd on bd.id = ub.badge_id
      where ub.user_id = ${member.userId} and bd.slug = ${slug}
    `;
    expect(rows[0]).toMatchObject({ count: '1', source: 'manual_admin' });

    const removed = await admin.agent
      .delete(`/api/v1/admin/users/${member.userId}/badges/${publicId}`)
      .set('Origin', ORIGIN);
    expect(removed.status).toBe(200);
    expect((removed.body.badges as Array<{ slug: string }>).map((row) => row.slug)).not.toContain(
      slug,
    );
  });

  it('stores uploaded badge icons as webp and keeps legacy png keys readable', async () => {
    const admin = await signedInAt('bdgimg');
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, active)
      values (${admin.userId}, 'super_admin', true)
    `;

    const definition = await admin.agent
      .post('/api/v1/admin/badges')
      .set('Origin', ORIGIN)
      .send({
        slug: `icon_badge_${RUN_ID}`.replace(/[^a-z0-9_]/g, '').slice(0, 40),
        category: 'social',
        name: { tr: 'İkon', en: 'Icon', de: 'Icon' },
        description: { tr: 'İkon', en: 'Icon', de: 'Icon' },
        requirementType: 'friendship_count',
        requirementThreshold: 1,
      });
    expect(definition.status).toBe(201);
    const publicId = definition.body.badge.publicId as string;
    const slug = definition.body.badge.slug as string;

    const png = await sharp({
      create: { width: 900, height: 600, channels: 3, background: { r: 10, g: 80, b: 160 } },
    })
      .png()
      .toBuffer();

    const upload = await admin.agent
      .post(`/api/v1/admin/badges/${publicId}/icon`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(png);
    expect(upload.status).toBe(200);
    expect(upload.body.badge.iconUrl).toMatch(
      new RegExp(`^/api/v1/badges/${slug}/icon\\?v=[a-f0-9]{20}$`),
    );

    const stored = await created.db.sql<{ icon_key: string | null }[]>`
      select icon_key from badge_definitions where id = ${publicId}
    `;
    const webpKey = stored[0]?.icon_key ?? '';
    expect(webpKey.endsWith('.webp')).toBe(true);

    const served = await admin.agent.get(`/api/v1/badges/${slug}/icon`);
    expect(served.status).toBe(200);
    expect(String(served.headers['content-type'])).toContain('image/webp');
    expect(Buffer.isBuffer(served.body)).toBe(true);
    const metadata = await sharp(served.body as Buffer).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBe(BADGE_ICON_MAX_EDGE);
    // Oran korunur: 900x600 girdi 512 kenara küçültülünce yükseklik ~341 olur.
    expect(Math.abs((metadata.width ?? 0) / (metadata.height ?? 1) - 900 / 600)).toBeLessThan(0.02);

    const replacement = await sharp({
      create: { width: 80, height: 80, channels: 3, background: '#ee3322' },
    })
      .png()
      .toBuffer();
    const replaced = await admin.agent
      .post(`/api/v1/admin/badges/${publicId}/icon`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(replacement);
    expect(replaced.status).toBe(200);
    expect(replaced.body.badge.iconUrl).not.toBe(upload.body.badge.iconUrl);
    const replacementImage = await admin.agent.get(replaced.body.badge.iconUrl as string);
    expect(replacementImage.status).toBe(200);
    expect(replacementImage.body).not.toEqual(served.body);
    await created.db.sql`update badge_definitions set active = false where id = ${publicId}`;
    expect((await admin.agent.get(`/api/v1/badges/${slug}/icon`)).status).toBe(404);
    expect((await admin.agent.get(`/api/v1/admin/badges/${publicId}/icon`)).status).toBe(200);
    await created.db.sql`update badge_definitions set active = true where id = ${publicId}`;

    // Eski kayıtlar PNG anahtarını ve özgün dosyayı korur; gösterim WebP olur.
    const storage = created.app.get(ObjectStorageService);
    const legacyKey = storage.createBadgeImageKey(slug, 'png');
    await storage.putObject({ key: legacyKey, body: png, mimeType: 'image/png' });
    await created.db.sql`
      update badge_definitions set icon_key = ${legacyKey} where id = ${publicId}
    `;
    const legacy = await admin.agent.get(`/api/v1/badges/${slug}/icon`);
    expect(legacy.status).toBe(200);
    expect(String(legacy.headers['content-type'])).toContain('image/webp');
    expect((await sharp(legacy.body as Buffer).metadata()).format).toBe('webp');
    const unchanged = await created.db.sql<{ icon_key: string | null }[]>`
      select icon_key from badge_definitions where id = ${publicId}
    `;
    expect(unchanged[0]?.icon_key).toBe(legacyKey);
    const original = await storage.getObject(legacyKey, { original: true });
    const chunks: Buffer[] = [];
    for await (const chunk of original.file.getStream())
      chunks.push(Buffer.from(chunk as Uint8Array));
    expect(original.contentType).toBe('image/png');
    expect(Buffer.concat(chunks)).toEqual(png);
  });
});
