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
});
