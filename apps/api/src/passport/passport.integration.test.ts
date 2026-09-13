import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { createDatabaseClient, type DatabaseClient } from '@sosyospark/database';
import { PassportRepository } from './passport.repository.js';
import { PassportAchievementService } from './passport-achievement.service.js';
import { PassportService } from './passport.service.js';
import { SocialRepository } from '../social/social.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import { backfillPassport } from './passport-backfill.js';
import { PassportShareService } from './passport-share.service.js';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import { Test } from '@nestjs/testing';
import { StreamableFile, UnauthorizedException } from '@nestjs/common';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { PassportController } from './passport.controller.js';
import { PassportShareController } from './passport-share.controller.js';
import { SessionService } from '../auth/session.service.js';
import { API_ENV } from '../tokens.js';

// No environment URL accepted: this suite can only reach an explicitly opted-in disposable socket.
const enabled = process.env.PASSPORT_DISPOSABLE_TEST === 'YES';
describe.skipIf(!enabled)('İzole PostgreSQL Sosyal Pasaport', () => {
  let database: DatabaseClient;
  let repository: PassportRepository;
  let achievements: PassportAchievementService;
  let service: PassportService;
  let province: string;
  let category: string;
  const emit = vi.fn();

  beforeAll(async () => {
    process.env.PGHOST = '/tmp/sosyospark-passport-validation/socket';
    process.env.PGPORT = '55486';
    process.env.PGUSER = 'sosyospark';
    database = createDatabaseClient({ connectionString: 'postgresql:///passport_test', max: 4 });
    const [identity] =
      await database.sql`select current_database() as name, inet_server_addr() as address`;
    if (identity?.name !== 'passport_test' || identity.address !== null)
      throw new Error('İzole DB doğrulanamadı');
    const folder = new URL('../../../../packages/database/drizzle/', import.meta.url);
    const journal = JSON.parse(await readFile(new URL('meta/_journal.json', folder), 'utf8')) as {
      entries: { tag: string }[];
    };
    const [existing] = await database.sql`select to_regclass('public.users') as users`;
    if (!existing?.users) {
      for (const entry of journal.entries) {
        const migration = await readFile(new URL(`${entry.tag}.sql`, folder), 'utf8');
        for (const statement of migration.split('--> statement-breakpoint')) {
          if (statement.trim()) await database.sql.unsafe(statement);
        }
      }
    }
    repository = new PassportRepository(database);
    const notifications = new NotificationsService(database, {
      emit,
    } as unknown as RealtimeService);
    achievements = new PassportAchievementService(repository, notifications);
    service = new PassportService(repository, new SocialRepository(database));
    const [p] =
      await database.sql`insert into provinces (code, name, slug) values ('99', 'Test', 'passport-test') on conflict (code) do update set name=excluded.name returning id`;
    province = p!.id;
    const [c] = await database.sql`select id from event_categories limit 1`;
    category = c!.id;
  });
  afterAll(async () => {
    await database?.close();
  });

  async function user() {
    const id = randomUUID();
    const username = `p${id.replaceAll('-', '').slice(0, 20)}`;
    await database.sql`insert into users(id, email, normalized_email) values (${id}, ${`${username}@example.test`}, ${`${username}@example.test`})`;
    await database.sql`insert into user_profiles(user_id, username, normalized_username, first_name, last_name, birth_date, hide_last_name)
      values (${id}, ${username}, ${username}, 'Ada', 'Gizli', '1990-01-01', true)`;
    return { id, username, platformRole: 'standard_user' };
  }
  async function event(userId: string, completed = false) {
    const [e] =
      await database.sql`insert into events(slug,title,description,category_id,organizer_type,organizer_user_id,province_id,scope,status,capacity,starts_at,ends_at,registration_deadline,completed_at)
      values (${`p-${randomUUID()}`}, 'Gizli etkinlik', 'Özel ayrıntı', ${category}, 'user', ${userId}, ${province}, 'province', ${completed ? 'completed' : 'published'}, 20,
      now() - interval '2 hours', now() - interval '1 hour', now() - interval '3 hours', ${completed ? new Date().toISOString() : null}) returning id`;
    return e!.id as string;
  }
  async function attendance(userId: string, verified = true, source = 'organizer') {
    const eventId = await event(userId);
    const [p] =
      await database.sql`insert into event_participations(event_id,user_id,status) values (${eventId},${userId},'checked_in') returning id`;
    const [ci] =
      await database.sql`insert into event_check_ins(event_id,participation_id,checked_in_by_user_id,attendance_level,verification_source,verified_at)
      values (${eventId},${p!.id},${userId},${verified ? 'verified' : 'self_present'},${source},${verified ? new Date().toISOString() : null}) returning id`;
    return ci!.id as string;
  }

  it('migration kataloğu, private default ve FK/unique kısıtları', async () => {
    const u = await user();
    expect(await database.sql`select code from passport_stamp_definitions`).toHaveLength(5);
    expect((await repository.profile(u.username))?.visibility).toBe('private');
    const [definition] = await database.sql`select id from passport_stamp_definitions limit 1`;
    await expect(
      database.sql`insert into user_passport_stamps(user_id,stamp_definition_id,earned_at,source_type) values (${randomUUID()},${definition!.id},now(),'future_challenge')`,
    ).rejects.toMatchObject({ code: '23503' });
    await database.sql`insert into user_passport_stamps(user_id,stamp_definition_id,earned_at,source_type) values (${u.id},${definition!.id},now(),'future_challenge')`;
    await expect(
      database.sql`insert into user_passport_stamps(user_id,stamp_definition_id,earned_at,source_type) values (${u.id},${definition!.id},now(),'future_challenge')`,
    ).rejects.toMatchObject({ code: '23505' });
    expect(
      (await database.sql`select source_id from user_passport_stamps where user_id=${u.id}`)[0]
        ?.source_id,
    ).toBeNull();
    await expect(repository.setVisibility(u.id, 'invalid' as 'private')).rejects.toMatchObject({
      code: '22P02',
    });
  });
  it('ilk katılım, source kimliği ve duplicate engeli', async () => {
    const u = await user();
    const sourceId = await attendance(u.id);
    const awarded = await repository.sync(u.id);
    expect(awarded.map((s) => s.code)).toEqual(['first_event']);
    expect(awarded[0]).toMatchObject({ sourceType: 'event_check_in', sourceId });
    expect(await repository.sync(u.id)).toEqual([]);
  });
  it.each([4, 5, 9, 10])('%i doğrulanmış etkinlik eşiği', async (count) => {
    const u = await user();
    for (let n = 0; n < count; n++) await attendance(u.id);
    const codes = (await repository.sync(u.id)).map((s) => s.code);
    expect(codes).toEqual(
      count < 5
        ? ['first_event']
        : count < 10
          ? ['first_event', 'events_5']
          : ['first_event', 'events_5', 'events_10'],
    );
  });
  it.each(['event_qr', 'event_code', 'organizer', 'ticket_scan'])(
    '%s kaynağını kabul eder',
    async (source) => {
      const u = await user();
      await attendance(u.id, true, source);
      expect((await repository.sync(u.id)).map((stamp) => stamp.code)).toEqual(['first_event']);
    },
  );
  it('verified_at eksikse veya katılım iptal edilmişse ödül yok', async () => {
    const u = await user();
    const ci = await attendance(u.id);
    await database.sql`update event_check_ins set verified_at=null where id=${ci}`;
    expect(await repository.sync(u.id)).toEqual([]);
    await database.sql`update event_check_ins set verified_at=now() where id=${ci}`;
    await database.sql`update event_participations set status='cancelled_by_admin' where user_id=${u.id}`;
    expect(await repository.sync(u.id)).toEqual([]);
  });
  it('self-present, none kaynağı ve yalnız kayıt ödül değildir', async () => {
    const u = await user();
    await attendance(u.id, false, 'none');
    await attendance(u.id, true, 'none');
    const e = await event(u.id);
    await database.sql`insert into event_participations(event_id,user_id,status) values (${e},${u.id},'confirmed')`;
    expect(await repository.sync(u.id)).toEqual([]);
  });
  it('gerçek üyelik geçmişi korunur; onaysız grup ödül değildir', async () => {
    const u = await user();
    const [c] = await database.sql`select id from group_categories limit 1`;
    const [g] =
      await database.sql`insert into groups(slug,name,description,category_id,creator_user_id,province_id,scope,status)
      values (${`p-${randomUUID()}`},'Gizli grup','Gizli',${c!.id},${u.id},${province},'province','draft') returning id`;
    const [m] =
      await database.sql`insert into group_memberships(group_id,user_id,status,ended_at) values (${g!.id},${u.id},'left',now()) returning id`;
    expect(await repository.sync(u.id)).toEqual([]);
    await database.sql`update groups set approved_at=now(),status='active' where id=${g!.id}`;
    expect((await repository.sync(u.id))[0]).toMatchObject({
      code: 'first_group',
      sourceType: 'group_membership',
      sourceId: m!.id,
    });
  });
  it('yalnız tamamlanmış bireysel organizasyon ödüllendirilir', async () => {
    const u = await user();
    await event(u.id);
    expect(await repository.sync(u.id)).toEqual([]);
    const e = await event(u.id, true);
    expect((await repository.sync(u.id))[0]).toMatchObject({
      code: 'first_hosted_event',
      sourceType: 'event_organizer',
      sourceId: e,
    });
  });
  it('eşzamanlı sync tek damga ve tek bildirim üretir', async () => {
    const u = await user();
    await attendance(u.id);
    const results = await Promise.all([
      achievements.sync(u.id),
      achievements.sync(u.id),
      achievements.sync(u.id),
    ]);
    expect(results.flat()).toHaveLength(1);
    expect(
      await database.sql`select id from notifications where recipient_user_id=${u.id}`,
    ).toHaveLength(1);
    expect(emit).toHaveBeenCalled();
  });
  it('backfill dry-run yazmaz; yazma idempotent ve sessizdir', async () => {
    const u = await user();
    await attendance(u.id);
    const before = await database.sql`select id from user_passport_stamps`;
    await backfillPassport(repository, achievements, { dryRun: true, batchSize: 2 });
    expect(await database.sql`select id from user_passport_stamps`).toHaveLength(before.length);
    await backfillPassport(repository, achievements, { dryRun: false, batchSize: 2 });
    expect(
      (await backfillPassport(repository, achievements, { dryRun: false, batchSize: 2 })).stamps,
    ).toBe(0);
    expect(
      await database.sql`select id from notifications where recipient_user_id=${u.id}`,
    ).toHaveLength(0);
  });
  it('bildirim hatasından sonra kazanım DB içinde korunur ve tekrar bildirilmez', async () => {
    const u = await user();
    await attendance(u.id);
    const create = vi.fn().mockRejectedValue(new Error('offline'));
    const failingNotifications = new PassportAchievementService(repository, {
      create,
    } as unknown as NotificationsService);
    expect((await failingNotifications.sync(u.id)).map((stamp) => stamp.code)).toEqual([
      'first_event',
    ]);
    expect(
      await database.sql`select id from user_passport_stamps where user_id=${u.id}`,
    ).toHaveLength(1);
    expect(await failingNotifications.sync(u.id)).toEqual([]);
    expect(create).toHaveBeenCalledTimes(1);
  });
  it('public/friends/private, gerçek arkadaşlık, engel ve veri minimizasyonu', async () => {
    const owner = await user();
    const viewer = await user();
    await attendance(owner.id);
    await repository.sync(owner.id);
    await expect(service.get(viewer, owner.username)).rejects.toThrow();
    expect((await service.get(owner, owner.username)).stamps).toHaveLength(5);
    await repository.setVisibility(owner.id, 'public');
    const response = await service.get(viewer, owner.username);
    expect(response.stamps).toHaveLength(1);
    expect(JSON.stringify(response)).not.toMatch(
      /Gizli|sourceId|sourceType|eventId|groupId|location/,
    );
    await repository.setVisibility(owner.id, 'friends');
    await expect(service.get(viewer, owner.username)).rejects.toThrow();
    await database.sql`insert into friendships(user_low_id,user_high_id) values (least(${owner.id}::uuid,${viewer.id}::uuid),greatest(${owner.id}::uuid,${viewer.id}::uuid))`;
    expect((await service.get(viewer, owner.username)).stamps).toHaveLength(1);
    await database.sql`insert into user_blocks(blocker_user_id,blocked_user_id) values (${viewer.id},${owner.id})`;
    await expect(service.get(viewer, owner.username)).rejects.toThrow();
  });

  it('kalıcı opt-in, unique UUIDv4, revoke, rotation ve public görünürlük izolasyonu', async () => {
    const owner = await user();
    const other = await user();
    const sharing = new PassportShareService(repository, {} as ObjectStorageService);
    expect(await repository.profile(owner.username)).toMatchObject({
      shareEnabled: false,
      shareId: null,
    });
    await repository.setVisibility(owner.id, 'public');
    await expect(sharing.get(owner.id)).rejects.toMatchObject({ status: 404 });
    const first = await sharing.setShare(owner.id, true);
    expect(first.shareId).not.toBe(owner.id);
    expect(first.shareId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect((await sharing.get(first.shareId!)).profile.displayName).toBe('Ada');
    await expect(
      database.sql`update user_profiles set passport_share_enabled=true, passport_share_id=${first.shareId}::uuid, passport_share_created_at=now() where user_id=${other.id}`,
    ).rejects.toMatchObject({ code: '23505' });
    await sharing.setShare(owner.id, false);
    await expect(sharing.get(first.shareId!)).rejects.toMatchObject({ status: 404 });
    expect((await sharing.setShare(owner.id, true)).shareId).not.toBe(first.shareId);
    expect((await repository.profile(owner.username))?.visibility).toBe('public');
    const responses = await Promise.all(
      Array.from({ length: 4 }, () => sharing.setShare(other.id, true)),
    );
    expect(new Set(responses.map((response) => response.shareId)).size).toBe(1);
  });

  it('43 doğrulanmış attendance kayıpsız; RSVP/self-present yok; özel alanlar filtreli', async () => {
    const owner = await user();
    for (let index = 0; index < 43; index++) await attendance(owner.id);
    await attendance(owner.id, false, 'none');
    await attendance(owner.id, true, 'none');
    const registered = await event(owner.id);
    await database.sql`insert into event_participations(event_id,user_id,status) values (${registered},${owner.id},'confirmed')`;
    expect(await repository.attendance(owner.id)).toHaveLength(43);
    await database.sql`update events set public_participant_list=true where organizer_user_id=${owner.id}`;
    expect((await repository.attendance(owner.id)).every((entry) => !entry.shareDetails)).toBe(
      true,
    );
    const own = await service.get(owner, owner.username);
    expect(own.profile.birthDate).toBe('1990-01-01');
    expect(own.attendance).toHaveLength(43);
    const sharing = new PassportShareService(repository, {} as ObjectStorageService);
    const { shareId } = await sharing.setShare(owner.id, true);
    const data = await sharing.get(shareId!);
    expect(data.attendance).toHaveLength(43);
    expect(JSON.stringify(data)).not.toMatch(
      /Gizli|1990|birthDate|userId|email|sourceId|avatarKey/,
    );
    expect(JSON.stringify(data)).not.toContain(owner.id);
  });

  it('20 gerçek rozetten earned_at azalan son 12; milestone kullanılmaz', async () => {
    const owner = await user();
    for (let index = 0; index < 20; index++) {
      const [badge] =
        await database.sql`insert into badge_definitions(slug,category,name_tr,name_en,name_de,description_tr,description_en,description_de)
        values (${`test-${randomUUID()}`},'event',${`Rozet ${index}`},'Badge','Badge','A','A','A') returning id`;
      await database.sql`insert into user_badges(user_id,badge_id,earned_at,source) values (${owner.id},${badge!.id},${new Date(2026, 0, index + 1).toISOString()},'test')`;
    }
    const badges = await repository.badges(owner.id);
    expect(badges).toHaveLength(12);
    expect(badges[0]?.title).toBe('Rozet 19');
    expect(badges[11]?.title).toBe('Rozet 8');
  });

  it('gerçek HTTP/DB: oturum ve origin koruması, anonim GET, medya iptali ve rotation', async () => {
    const owner = await user();
    await database.sql`update user_profiles set avatar_key='test/avatar' where user_id=${owner.id}`;
    const sharing = new PassportShareService(repository, {
      getObject: async () => ({
        file: new StreamableFile(Buffer.from('test')),
        contentType: 'image/png',
      }),
    } as unknown as ObjectStorageService);
    const module = await Test.createTestingModule({
      controllers: [PassportController, PassportShareController],
      providers: [
        { provide: PassportService, useValue: service },
        { provide: PassportShareService, useValue: sharing },
        {
          provide: API_ENV,
          useValue: {
            SESSION_COOKIE_SECURE: false,
            APP_ORIGIN: 'http://passport.test',
            CORS_ORIGIN: 'http://passport.test',
          },
        },
        {
          provide: SessionService,
          useValue: {
            resolveSession: async (token: string) => {
              if (token !== 'owner-session') throw new UnauthorizedException();
              return {
                sessionId: 'test',
                user: { ...owner, profile: { username: owner.username } },
              };
            },
          },
        },
      ],
    }).compile();
    const app = module.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    await app.init();
    try {
      const http = request(app.getHttpServer());
      const cookie = 'sosyospark_session=owner-session';
      await http.get(`/api/v1/passport/users/${owner.username}`).expect(401);
      await http.patch('/api/v1/passport/me/share').send({ enabled: true }).expect(401);
      await http
        .patch('/api/v1/passport/me/share')
        .set('Cookie', cookie)
        .send({ enabled: true })
        .expect(403);
      const update = (enabled: unknown) =>
        http
          .patch('/api/v1/passport/me/share')
          .set('Cookie', cookie)
          .set('Origin', 'http://passport.test')
          .send({ enabled });
      await update('true').expect(400);
      const first = await update(true).expect(200);
      const path = `/api/v1/passport/share/${first.body.shareId}`;
      const data = await http.get(path).expect(200);
      expect(data.headers['cache-control']).toBe('no-store');
      expect(JSON.stringify(data.body)).not.toContain(owner.id);
      await http.get(`${path}/avatar`).expect('Cache-Control', 'no-store').expect(200);
      await update(false).expect(200);
      await http.get(path).expect(404);
      await http.get(`${path}/avatar`).expect(404);
      const second = await update(true).expect(200);
      expect(second.body.shareId).not.toBe(first.body.shareId);
      await http.get('/api/v1/passport/me').set('Cookie', cookie).expect(200);
      await expect(
        database.sql`update user_profiles set passport_share_id=null where user_id=${owner.id}`,
      ).rejects.toMatchObject({ code: '23514' });
    } finally {
      await app.close();
    }
  });
});
