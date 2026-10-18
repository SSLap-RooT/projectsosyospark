import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildDatabaseUrl, loadApiEnv } from '@sosyospark/config';
import {
  createDatabaseClient,
  dispatchEventCompletions,
  notifyEventCancellation,
  seedTurkiyeLocations,
  type DatabaseClient,
} from '@sosyospark/database';
import { refreshBadges } from './refresh-badges.js';
import { PresenceService } from '../realtime/presence.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SystemMessagesService } from '../system-messages/system-messages.service.js';

describe('member experience persistence', () => {
  let database: DatabaseClient;
  let province: string;
  let district: string;
  let categories: string[];
  const realtime = { emit: vi.fn() } as unknown as RealtimeService;
  beforeAll(async () => {
    database = createDatabaseClient({
      connectionString: buildDatabaseUrl(loadApiEnv(process.env)),
      max: 4,
    });
    await seedTurkiyeLocations(database);
    const [location] =
      await database.sql`select province_id,id from districts order by code limit 1`;
    province = location!.province_id;
    district = location!.id;
    categories = (await database.sql`select id from event_categories order by slug limit 4`).map(
      (c) => c.id,
    );
    expect(categories).toHaveLength(4);
  });
  afterAll(async () => database?.close());

  async function user() {
    const id = randomUUID();
    const email = `${id}@example.test`;
    await database.sql`insert into users(id,email,normalized_email) values (${id},${email},${email})`;
    return id;
  }
  async function earned(userId: string) {
    await refreshBadges(database, userId);
    return (
      await database.sql`select b.requirement_type from user_badges u join badge_definitions b on b.id=u.badge_id where u.user_id=${userId}`
    ).map((row) => row.requirement_type);
  }

  async function event(owner: string, category = categories[0]!, groupId: string | null = null) {
    const [row] = await database.sql`insert into events
      (slug,title,description,category_id,organizer_type,organizer_user_id,organizer_group_id,province_id,scope,status,capacity,starts_at,ends_at,registration_deadline)
      values (${`badge-${randomUUID()}`},'Badge event','Integration fixture',${category},${groupId ? 'group' : 'user'},${groupId ? null : owner},${groupId},${province},'province','published',30,
        now()-interval '2 hours',now()-interval '1 hour',now()-interval '3 hours') returning id`;
    if (groupId)
      await database.sql`insert into event_status_history(event_id,from_status,to_status,actor_user_id) values (${row!.id},null,'published',${owner})`;
    return row!.id as string;
  }

  async function attend(userId: string, eventId: string, verified = true) {
    const [p] = await database.sql`insert into event_participations(event_id,user_id,status)
      values (${eventId},${userId},'checked_in') returning id`;
    await database.sql`insert into event_check_ins(event_id,participation_id,checked_in_by_user_id,attendance_level,verification_source,verified_at)
      values (${eventId},${p!.id},${userId},${verified ? 'verified' : 'self_present'},${verified ? 'organizer' : 'none'},${verified ? new Date().toISOString() : null})`;
  }

  async function group(owner: string) {
    const [category] = await database.sql`select id from group_categories limit 1`;
    const [row] =
      await database.sql`insert into groups(slug,name,description,category_id,creator_user_id,province_id,scope,status)
      values (${`badge-${randomUUID()}`},'Badge group','Integration fixture',${category!.id},${owner},${province},'province','active') returning id`;
    return row!.id as string;
  }

  it('notifies event completion once, respects preferences and only invites verified attendees to post', async () => {
    const owner = await user();
    const verified = await user();
    const registered = await user();
    const optedOut = await user();
    const cancelled = await user();
    const eventId = await event(owner);
    await attend(verified, eventId);
    for (const id of [registered, optedOut, cancelled]) {
      await database.sql`insert into event_participations(event_id,user_id,status)
        values (${eventId},${id},${id === cancelled ? 'cancelled_by_organizer' : 'confirmed'})`;
    }
    await database.sql`insert into notification_preferences(user_id,event_update) values (${optedOut},false)`;
    await Promise.all([
      dispatchEventCompletions(database.sql),
      dispatchEventCompletions(database.sql),
    ]);
    const rows = await database.sql`select recipient_user_id, metadata_json from notifications
      where entity_public_id=(select public_id from events where id=${eventId})`;
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.recipient_user_id === verified)?.metadata_json.canPost).toBe(true);
    expect(rows.find((r) => r.recipient_user_id === registered)?.metadata_json.canPost).toBe(false);
    expect(rows.every((r) => r.metadata_json.action === 'event.completed')).toBe(true);
    expect(await dispatchEventCompletions(database.sql)).toBe(0);
  });

  it('cancellation includes waitlisted members, deduplicates and rolls back notifications with the event', async () => {
    const owner = await user();
    const registered = await user();
    const waiting = await user();
    const optedOut = await user();
    const eventId = await event(owner);
    for (const id of [registered, waiting, optedOut]) {
      await database.sql`insert into event_participations(event_id,user_id,status,waitlist_position)
        values (${eventId},${id},${id === waiting ? 'waitlisted' : 'confirmed'},${id === waiting ? 1 : null})`;
    }
    await database.sql`insert into notification_preferences(user_id,event_update) values (${optedOut},false)`;
    await expect(
      database.sql.begin(async (sql) => {
        await sql`update events set status='cancelled',cancellation_reason='Hava koşulları' where id=${eventId}`;
        expect(await notifyEventCancellation(sql, eventId, owner)).toBe(2);
        throw new Error('rollback fixture');
      }),
    ).rejects.toThrow('rollback fixture');
    const notifications = () => database.sql`select * from notifications where
      entity_public_id=(select public_id from events where id=${eventId})`;
    expect(await notifications()).toHaveLength(0);
    await database.sql.begin(async (sql) => {
      await sql`update events set status='cancelled',cancellation_reason='Hava koşulları' where id=${eventId}`;
      expect(await notifyEventCancellation(sql, eventId, owner)).toBe(2);
    });
    expect(await notifyEventCancellation(database.sql, eventId, owner)).toBe(0);
    expect((await notifications()).map((r) => r.recipient_user_id).sort()).toEqual(
      [registered, waiting].sort(),
    );
    expect((await notifications())[0]!.metadata_json.reason).toBe('Hava koşulları');
  });

  it('uses only past commitments and verified evidence, with a strict 50 percent boundary', async () => {
    const id = await user();
    const empty = await earned(id);
    expect(empty).not.toContain('reliable_participant');
    expect(empty).not.toContain('low_trust');
    await attend(id, await event(id));
    expect(await earned(id)).toContain('reliable_participant');
    await attend(id, await event(id), false);
    expect(await earned(id)).not.toContain('reliable_participant');
    expect(await earned(id)).not.toContain('low_trust');
    const future = await event(id);
    await database.sql`update events set starts_at=now()+interval '1 day',ends_at=now()+interval '2 days' where id=${future}`;
    await database.sql`insert into event_participations(event_id,user_id,status) values (${future},${id},'confirmed')`;
    expect(await earned(id)).not.toContain('low_trust');
    const cancelled = await event(id);
    await database.sql`update events set status='cancelled' where id=${cancelled}`;
    await database.sql`insert into event_participations(event_id,user_id,status) values (${cancelled},${id},'confirmed')`;
    expect(await earned(id)).not.toContain('low_trust');
    await attend(id, await event(id), false);
    expect(await earned(id)).toContain('low_trust');
    await database.sql`update event_check_ins set attendance_level='verified',verification_source='organizer',verified_at=now()
      where participation_id in (select id from event_participations where user_id=${id})`;
    expect(await earned(id)).toContain('reliable_participant');
    expect(await earned(id)).not.toContain('low_trust');
  });

  it('counts distinct categories and photographed events, and retains permanent awards', async () => {
    const id = await user();
    const eventIds: string[] = [];
    for (let i = 0; i < 10; i++) {
      const eventId = await event(id, categories[Math.min(i, 3)]!);
      eventIds.push(eventId);
      await attend(id, eventId);
      if (i < 8) {
        const [post] =
          await database.sql`insert into posts(author_user_id,province_id,scope,event_id,body)
          values (${id},${province},'province',${eventId},'Event photo') returning id`;
        // Multiple pictures at one event must not inflate the event ratio.
        for (let position = 0; position < 2; position++)
          await database.sql`insert into post_media(post_id,storage_key,media_type,mime_type,size_bytes,position)
          values (${post!.id},${randomUUID()},'image','image/png',20,${position})`;
      }
      if (i === 2) expect(await earned(id)).not.toContain('event_category_explorer');
    }
    expect(await earned(id)).toContain('event_category_explorer');
    expect(await earned(id)).not.toContain('city_explorer');
    const [post] =
      await database.sql`insert into posts(author_user_id,province_id,scope,event_id,body)
      values (${id},${province},'province',${eventIds[8]!},'Ninth photographed event') returning id`;
    await database.sql`insert into post_media(post_id,storage_key,media_type,mime_type,size_bytes,position)
      values (${post!.id},${randomUUID()},'image','image/png',20,0)`;
    expect(await earned(id)).toContain('city_explorer');
    await database.sql`update posts set status='deleted',deleted_at=now() where author_user_id=${id}`;
    await database.sql`update events set category_id=${categories[0]!} where organizer_user_id=${id}`;
    expect(await earned(id)).toEqual(
      expect.arrayContaining(['city_explorer', 'event_category_explorer']),
    );
  });

  it('uses the actual organizer and revokes weekly awards as events age out', async () => {
    const id = await user();
    const creator = await user();
    const groupId = await group(creator);
    for (let i = 0; i < 3; i++) await event(id);
    for (let i = 0; i < 2; i++) await event(id, categories[0], groupId);
    expect(await earned(id)).toEqual(
      expect.arrayContaining(['weekly_individual_host', 'weekly_group_host']),
    );
    expect(await earned(creator)).not.toContain('weekly_group_host');
    await database.sql`update events set starts_at=now()-interval '8 days',ends_at=now()-interval '7 days',registration_deadline=now()-interval '9 days'
      where organizer_user_id=${id} or organizer_group_id=${groupId}`;
    expect(await earned(id)).not.toContain('weekly_individual_host');
    expect(await earned(id)).not.toContain('weekly_group_host');
  });

  it('requires active roles and an approved spokesperson application, and expires premium', async () => {
    const id = await user();
    const groupId = await group(id);
    await database.sql`insert into community_role_assignments(user_id,role,province_id,district_id)
      values (${id},'province_representative',${province},null),(${id},'district_representative',${province},${district})`;
    const [application] =
      await database.sql`insert into community_role_applications(user_id,role,group_id,statement)
      values (${id},'group_representative',${groupId},'Integration test application statement') returning id`;
    await database.sql`insert into community_role_assignments(user_id,role,group_id,application_id)
      values (${id},'group_representative',${groupId},${application!.id})`;
    expect(await earned(id)).toEqual(
      expect.arrayContaining(['province_responsible', 'district_responsible']),
    );
    expect(await earned(id)).not.toContain('group_spokesperson');
    await database.sql`update community_role_applications set status='approved' where id=${application!.id}`;
    expect(await earned(id)).toContain('group_spokesperson');
    const [plan] = await database.sql`select id from premium_plans limit 1`;
    await database.sql`insert into user_premium_subscriptions(user_id,plan_id,status,starts_at,expires_at,grant_source,granted_by_user_id,grant_reason)
      values (${id},${plan!.id},'active',now()-interval '2 days',now()+interval '1 day','admin',${id},'Integration fixture')`;
    expect(await earned(id)).toContain('active_premium');
    await database.sql`update user_premium_subscriptions set expires_at=now()-interval '1 day' where user_id=${id}`;
    await database.sql`update community_role_assignments set active=false,revoked_at=now() where user_id=${id}`;
    const badges = await earned(id);
    for (const type of [
      'province_responsible',
      'district_responsible',
      'group_spokesperson',
      'active_premium',
    ])
      expect(badges).not.toContain(type);
  });

  it('grants and revokes administrator badges from the actual assignment', async () => {
    const id = await user();
    expect(await earned(id)).not.toContain('platform_super_admin');
    await database.sql`insert into platform_role_assignments(user_id,role) values (${id},'super_admin')`;
    expect(await earned(id)).toContain('platform_super_admin');
    await database.sql`update platform_role_assignments set active=false,revoked_at=now() where user_id=${id}`;
    expect(await earned(id)).not.toContain('platform_super_admin');
  });

  it('requires each completed Istanbul day and revokes the badge when a day falls short', async () => {
    const id = await user();
    await database.sql`insert into user_online_days(user_id,day,milliseconds)
      select ${id}, (now() at time zone 'Europe/Istanbul')::date - n, 7200000 from generate_series(0,6) n`;
    expect(await earned(id)).not.toContain('daily_active_user');
    await database.sql`insert into user_online_days(user_id,day,milliseconds)
      values (${id},(now() at time zone 'Europe/Istanbul')::date-7,7200000)`;
    expect(await earned(id)).toContain('daily_active_user');
    await database.sql`update user_online_days set milliseconds=7199999 where user_id=${id} and day=(now() at time zone 'Europe/Istanbul')::date-3`;
    expect(await earned(id)).not.toContain('daily_active_user');
  });

  it('counts server-observed intervals once across tabs and excludes offline gaps', async () => {
    const id = await user();
    const tabs = [randomUUID(), randomUUID()];
    const presence = new PresenceService(database);
    await presence.heartbeat(id, tabs[0]!);
    await database.sql`update user_online_activity set last_accounted_at=now()-interval '30 seconds' where user_id=${id}`;
    await database.sql`update user_online_sessions set last_seen_at=now()-interval '30 seconds' where user_id=${id}`;
    await database.sql`insert into user_online_sessions(user_id,session_id,last_seen_at) values (${id},${tabs[1]!},now()-interval '30 seconds')`;
    await Promise.all(tabs.map((tab) => presence.heartbeat(id, tab)));
    const total = async () =>
      Number(
        (
          await database.sql`select coalesce(sum(milliseconds),0) as total from user_online_days where user_id=${id}`
        )[0]!.total,
      );
    const counted = await total();
    expect(counted).toBeGreaterThanOrEqual(29000);
    expect(counted).toBeLessThan(35000);
    await database.sql`update user_online_activity set last_accounted_at=now()-interval '5 minutes' where user_id=${id}`;
    await database.sql`update user_online_sessions set last_seen_at=now()-interval '5 minutes' where user_id=${id}`;
    await presence.heartbeat(id, tabs[0]!);
    expect(await total()).toBe(counted);
  });

  it('synchronizes individual, bulk and archive reads in both directions without touching another user', async () => {
    const id = await user();
    const other = await user();
    const messages = new SystemMessagesService(database, realtime);
    const notifications = new NotificationsService(database, realtime);
    const create = (recipientUserId = id) =>
      messages.create({
        recipientUserId,
        templateKey: 'moderation_decision',
        subject: 'Test decision',
        body: 'Explanation',
      });
    const otherMessage = await create(other);
    const first = await create();
    const [notification] =
      await database.sql`select public_id from notifications where recipient_user_id=${id} and entity_public_id=${first}`;
    await notifications.markRead(id, notification!.public_id);
    expect((await messages.get(id, first)).message.readAt).not.toBeNull();
    expect(await messages.unreadCount(id)).toBe(0);
    const second = await create();
    await messages.markRead(id, second);
    expect(await notifications.unreadCount(id)).toEqual({ unreadCount: 0 });
    await create();
    await notifications.readAll(id);
    expect(await messages.unreadCount(id)).toBe(0);
    await create();
    await messages.markAllRead(id);
    expect(await notifications.unreadCount(id)).toEqual({ unreadCount: 0 });
    await messages.archive(id, await create());
    expect(await notifications.unreadCount(id)).toEqual({ unreadCount: 0 });
    expect((await messages.get(other, otherMessage)).message.readAt).toBeNull();
    expect(await notifications.unreadCount(other)).toEqual({ unreadCount: 1 });
    await expect(messages.markRead(id, otherMessage)).rejects.toMatchObject({ status: 404 });
  });
});
