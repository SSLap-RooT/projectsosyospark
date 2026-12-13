import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildDatabaseUrl, loadApiEnv } from '@sosyospark/config';
import {
  createDatabaseClient,
  seedTurkiyeLocations,
  type DatabaseClient,
  type TransactionSql,
} from '@sosyospark/database';
import { moderationReportResponseSchema, removeReportedMessageSchema } from '@sosyospark/contracts';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from './moderation.service.js';
import { MessagingService } from '../messaging/messaging.service.js';
import { GroupChatService } from '../group-chat/group-chat.service.js';
import { SocialRepository } from '../social/social.repository.js';
import type { RateLimitService } from '../auth/rate-limit.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import type { SystemMessagesService } from '../system-messages/system-messages.service.js';
import type { ChatSafetyService } from '../chat-safety/chat-safety.service.js';

// Uses the existing integration environment and migrated database. Fixtures have
// unique IDs; no database creation, migration replay, reset or global triggers.
const kinds = ['dm', 'event', 'group'] as const;
type Kind = (typeof kinds)[number];
const note = { resolutionNote: 'Raporlanan mesaj kaldırıldı.' };

describe('reported message removal', () => {
  let database: DatabaseClient;
  let moderation: ModerationService;
  let messaging: MessagingService;
  let groupChat: GroupChatService;
  let province: string;
  let district: string;
  let otherProvince: string;
  let otherDistrict: string;
  let siblingDistrict: string;
  let admin: ViewerScope;

  beforeAll(async () => {
    database = createDatabaseClient({
      connectionString: buildDatabaseUrl(loadApiEnv(process.env)),
      max: 6,
    });
    // Fail before writing fixtures if the required forward migration is missing.
    await database.sql`select deleted_at, deleted_by_user_id from dm_messages limit 0`;
    await database.sql`select 'group_chat_message'::moderation_target_type`;
    await seedTurkiyeLocations(database);
    const locations = await database.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p join districts d on d.province_id = p.id
      order by p.code, d.code
    `;
    const first = locations[0];
    const sibling = locations.find(
      (row) => row.province_id === first?.province_id && row.district_id !== first.district_id,
    );
    const other = locations.find((row) => row.province_id !== first?.province_id);
    if (!first || !sibling || !other) {
      throw new Error('Existing integration database must have seeded provinces and districts');
    }
    province = first.province_id;
    district = first.district_id;
    otherProvince = other.province_id;
    otherDistrict = other.district_id;
    siblingDistrict = sibling.district_id;
    moderation = new ModerationService(database);
    // Only external side effects are stubbed; all moderation, access and read SQL is real.
    const realtime = { emit: vi.fn() } as unknown as RealtimeService;
    const rateLimit = { assertUserAction: vi.fn() } as unknown as RateLimitService;
    const safety = { assertSendable: vi.fn() } as unknown as ChatSafetyService;
    messaging = new MessagingService(
      database,
      new SocialRepository(database),
      moderation,
      rateLimit,
      realtime,
      { unreadCount: vi.fn().mockResolvedValue(0) } as unknown as SystemMessagesService,
      safety,
    );
    groupChat = new GroupChatService(database, moderation, rateLimit, realtime, safety);
    admin = scope((await user()).id, 'super_admin');
  });

  afterAll(async () => {
    await database?.close();
  });

  function scope(
    userId: string,
    platformRole: ViewerScope['platformRole'] = 'standard_user',
  ): ViewerScope {
    return {
      userId,
      platformRole,
      provinceId: province,
      districtId: district,
      provinceSlug: 'mm-test',
      districtSlug: 'mm-test',
      locationChangedAt: new Date(),
      nextLocationChangeAt: new Date(),
      adminProvinceId: province,
      adminDistrictId: district,
    };
  }

  async function user() {
    const id = randomUUID();
    const username = `mm${id.replaceAll('-', '').slice(0, 18)}`;
    await database.sql`insert into users(id,email,normalized_email) values (${id},${`${username}@example.test`},${`${username}@example.test`})`;
    await database.sql`insert into user_profiles(user_id,username,normalized_username,first_name,last_name,birth_date,hide_last_name)
      values (${id},${username},${username},'Test','Member','1990-01-01',true)`;
    await database.sql`insert into user_locations(user_id,province_id,district_id) values (${id},${province},${district})`;
    return { id, username };
  }

  async function fixture(kind: Kind) {
    const sender = await user();
    const reader = await user();
    let eventId: string | null = null;
    let containerId: string;
    let containerPublicId: string;
    let groupId: string | null = null;
    const slug = `mm-${randomUUID()}`;
    if (kind === 'group') {
      const [category] = await database.sql`select id from group_categories limit 1`;
      const [g] =
        await database.sql`insert into groups(slug,name,description,category_id,creator_user_id,province_id,district_id,scope,status)
        values (${slug},'Test group','Test group description',${category!.id},${sender.id},${province},${district},'district','active') returning id,public_id`;
      groupId = g!.id;
      containerPublicId = g!.public_id;
      await database.sql`insert into group_memberships(group_id,user_id,role,status)
        values (${groupId},${sender.id},'owner','active'),(${groupId},${reader.id},'member','active')`;
      const [c] =
        await database.sql`insert into group_channels(group_id,slug,name,is_default,created_by_user_id,created_at)
        values (${groupId},'genel','genel',true,${sender.id},'2020-01-01') returning id`;
      containerId = c!.id;
    } else {
      if (kind === 'event') {
        const [category] = await database.sql`select id from event_categories limit 1`;
        const [e] =
          await database.sql`insert into events(slug,title,description,category_id,organizer_type,organizer_user_id,province_id,district_id,scope,status,capacity,starts_at,ends_at,registration_deadline)
          values (${slug},'Test event','Test event description',${category!.id},'user',${sender.id},${province},${district},'district','published',20,
            now()+interval '1 day',now()+interval '2 days',now()+interval '12 hours') returning id`;
        eventId = e!.id;
        await database.sql`insert into event_participations(event_id,user_id,status) values (${eventId},${reader.id},'confirmed')`;
      }
      const [low, high] = [sender.id, reader.id].sort();
      const [c] =
        await database.sql`insert into dm_conversations(user_low_id,user_high_id,event_id,created_at)
        values (${low!},${high!},${eventId},'2020-01-01') returning id,public_id`;
      containerId = c!.id;
      containerPublicId = c!.public_id;
      await database.sql`insert into dm_participants(conversation_id,user_id) values (${containerId},${sender.id}),(${containerId},${reader.id})`;
    }
    const table = kind === 'group' ? 'group_channel_messages' : 'dm_messages';
    const parentColumn = kind === 'group' ? 'channel_id' : 'conversation_id';
    async function message(
      body: string,
      at = '2024-01-01T00:00:00Z',
      author = sender.id,
      publicId = randomUUID(),
    ) {
      await database.sql`insert into ${database.sql(table)} (${database.sql(parentColumn)},sender_user_id,body,created_at,public_id)
        values (${containerId},${author},${body},${at},${publicId})`;
      return publicId;
    }
    const target = await message('Reported private message', '2024-01-03T00:00:00Z');
    async function report(publicId = target, reporter = reader.id) {
      const input = {
        targetType: kind === 'group' ? ('group_chat_message' as const) : ('dm_message' as const),
        targetPublicId: publicId,
        reasonCode: 'harassment' as const,
      };
      return (await moderation.createReport(scope(reporter), input)).report.publicId;
    }
    const reportId = await report();
    const stored = async () =>
      (await database.sql`select * from ${database.sql(table)} where public_id=${target}`)[0]!;
    const messages = (viewer = reader.id, limit = 20, cursor?: string) =>
      kind === 'group'
        ? groupChat.messages(viewer, slug, 'genel', limit, cursor)
        : messaging.messages(viewer, containerPublicId, limit, cursor);
    const preview = async () =>
      kind === 'group'
        ? (await groupChat.listChannels(reader.id, slug)).channels[0]!
        : messaging.get(reader.id, containerPublicId);
    return {
      kind,
      sender,
      reader,
      eventId,
      groupId,
      containerId,
      containerPublicId,
      slug,
      table,
      target,
      reportId,
      message,
      report,
      stored,
      messages,
      preview,
    };
  }

  it.each(['post', 'comment'] as const)(
    '%s evidence preserves the reported content and enforces scope',
    async (kind) => {
      const author = await user();
      const reporter = await user();
      const [post] =
        await database.sql`insert into posts(author_user_id, province_id, district_id, scope, body)
      values (${author.id}, ${province}, ${district}, 'district', 'Original reported post') returning id, public_id`;
      const [comment] = await database.sql`insert into post_comments(post_id, author_user_id, body)
      values (${post!.id}, ${author.id}, 'Original reported comment') returning public_id`;
      const key = `evidence/${randomUUID()}.webp`;
      const [media] =
        await database.sql`insert into post_media(post_id, storage_key, media_type, mime_type, size_bytes, position)
      values (${post!.id}, ${key}, 'image', 'image/webp', 100, 0) returning id`;
      const target = kind === 'post' ? post!.public_id : comment!.public_id;
      const reportId = (
        await moderation.createReport(scope(reporter.id), {
          targetType: kind,
          targetPublicId: target,
          reasonCode: 'harassment',
        })
      ).report.publicId;
      const table = kind === 'post' ? 'posts' : 'post_comments';
      await database.sql`update ${database.sql(table)} set body='Changed after report', status='deleted', deleted_at=now() where public_id=${target}`;
      const result = moderationReportResponseSchema.parse(await moderation.report(admin, reportId));
      expect(result.report.evidence).toMatchObject({
        type: kind,
        body: `Original reported ${kind}`,
        source: 'snapshot',
        authorName: author.username,
      });
      expect(JSON.stringify(result)).not.toContain(key);
      expect(
        (await moderation.mine(reporter.id, 20)).reports.find((r) => r.publicId === reportId)
          ?.evidence,
      ).toBeUndefined();
      await expect(moderation.report(scope(reporter.id), reportId)).rejects.toMatchObject({
        status: 403,
      });
      const outside = {
        ...scope(author.id, 'district_admin'),
        adminProvinceId: otherProvince,
        adminDistrictId: otherDistrict,
      };
      await expect(moderation.report(outside, reportId)).rejects.toMatchObject({ status: 404 });
      if (kind === 'post') {
        expect(result.report.evidence).toMatchObject({
          images: [
            {
              id: media!.id,
              url: `/api/v1/admin/moderation/reports/${reportId}/media/${media!.id}`,
            },
          ],
        });
        expect(await moderation.reportMediaKey(admin, reportId, media!.id)).toBe(key);
        await expect(moderation.reportMediaKey(outside, reportId, media!.id)).rejects.toMatchObject(
          { status: 404 },
        );
        await expect(
          moderation.reportMediaKey(admin, reportId, randomUUID()),
        ).rejects.toMatchObject({ status: 404 });
      }
      // Reports created before snapshots existed can read the retained current item.
      await database.sql`update moderation_reports set evidence_json=null where public_id=${reportId}`;
      expect((await moderation.report(admin, reportId)).report.evidence).toMatchObject({
        body: 'Changed after report',
        source: 'current',
      });
      const [stored] =
        await database.sql`select evidence_json from moderation_reports where public_id=${reportId}`;
      expect(stored!.evidence_json).toBeNull();
      if (kind === 'post')
        expect(await moderation.reportMediaKey(admin, reportId, media!.id)).toBe(key);
    },
  );

  it.each(['post', 'comment'] as const)(
    '%s: applies the decision and explains it to both members',
    async (kind) => {
      const author = await user();
      const reporter = await user();
      const [post] =
        await database.sql`insert into posts(author_user_id,province_id,district_id,scope,body)
      values (${author.id},${province},${district},'district','Reported content') returning id,public_id`;
      const [comment] = await database.sql`insert into post_comments(post_id,author_user_id,body)
      values (${post!.id},${author.id},'Reported comment') returning public_id`;
      await database.sql`update posts set comment_count=1 where id=${post!.id}`;
      const target = kind === 'post' ? post!.public_id : comment!.public_id;
      const reportId = (
        await moderation.createReport(scope(reporter.id), {
          targetType: kind,
          targetPublicId: target,
          reasonCode: 'harassment',
        })
      ).report.publicId;
      await expect(
        moderation.resolveReport(admin, reportId, {
          action: kind === 'post' ? 'remove_comment' : 'remove_post',
          resolutionNote: 'Wrong action',
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect((await moderation.report(admin, reportId)).report.status).toBe('open');
      const resolutionNote = 'İçerik topluluk kurallarını ihlal ettiği için kaldırıldı.';
      await moderation.resolveReport(admin, reportId, {
        action: kind === 'post' ? 'remove_post' : 'remove_comment',
        resolutionNote,
      });
      const table = kind === 'post' ? 'posts' : 'post_comments';
      const [stored] =
        await database.sql`select status,deleted_at from ${database.sql(table)} where public_id=${target}`;
      expect(stored!.status).toBe('deleted');
      expect(stored!.deleted_at).not.toBeNull();
      const [counts] = await database.sql`select comment_count from posts where id=${post!.id}`;
      expect(counts!.comment_count).toBe(kind === 'comment' ? 0 : 1);
      const notices =
        await database.sql`select recipient_user_id,body from system_messages where entity_public_id=${reportId}`;
      expect(notices.map((n) => n.recipient_user_id).sort()).toEqual(
        [author.id, reporter.id].sort(),
      );
      expect(
        notices.every(
          (n) =>
            n.body.includes(resolutionNote) &&
            n.body.includes('kaldırılmış') &&
            n.body.includes('\n\nSonuç:'),
        ),
      ).toBe(true);
      await expect(
        moderation.resolveReport(admin, reportId, {
          action: 'no_violation',
          resolutionNote: 'Retry',
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(
        (await database.sql`select id from system_messages where entity_public_id=${reportId}`)
          .length,
      ).toBe(2);
    },
  );

  async function removalRows(target: string) {
    return database.sql`select * from admin_audit_events where action='report.remove_message' and target_public_id=${target}`;
  }

  it.each([
    'group',
    'event',
    'organization_profile',
    'ad_campaign',
    'story',
    'showcase_item',
  ] as const)(
    '%s: applies the matching action atomically and notifies both parties',
    async (kind) => {
      const author = await user();
      const reporter = await user();
      const slug = `decision-${randomUUID()}`;
      let target: { id: string; public_id: string };
      if (kind === 'group') {
        const [category] = await database.sql`select id from group_categories limit 1`;
        [target] =
          (await database.sql`insert into groups(slug,name,description,category_id,creator_user_id,province_id,district_id,scope,status)
          values (${slug},'Reported group','Reported group description',${category!.id},${author.id},${province},${district},'district','active') returning id,public_id`) as [
            typeof target,
          ];
      } else if (kind === 'event') {
        const [category] = await database.sql`select id from event_categories limit 1`;
        [target] =
          (await database.sql`insert into events(slug,title,description,category_id,organizer_type,organizer_user_id,province_id,district_id,scope,status,capacity,starts_at,ends_at,registration_deadline)
          values (${slug},'Reported event','Reported event description',${category!.id},'user',${author.id},${province},${district},'district','published',20,now()+interval '1 day',now()+interval '2 days',now()+interval '12 hours') returning id,public_id`) as [
            typeof target,
          ];
      } else if (kind === 'organization_profile' || kind === 'ad_campaign') {
        const [org] =
          await database.sql`insert into organizations(type,legal_name,owner_user_id,status)
          values ('business','Reported business',${author.id},'active') returning id`;
        const [profile] =
          await database.sql`insert into organization_profiles(organization_id,slug,display_name,province_id,district_id,status)
          values (${org!.id},${slug},'Reported business',${province},${district},'active') returning id,public_id`;
        target = profile as typeof target;
        if (kind === 'ad_campaign') {
          [target] =
            (await database.sql`insert into ad_campaigns(organization_profile_id,created_by_user_id,title,body,target_scope,province_id,district_id,starts_at,ends_at,status,price_kurus)
            values (${profile!.id},${author.id},'Reported ad','Reported ad content','district',${province},${district},now()-interval '1 hour',now()+interval '1 day','active',1000) returning id,public_id`) as [
              typeof target,
            ];
        }
      } else if (kind === 'story') {
        [target] =
          (await database.sql`insert into stories(user_id,province_id,district_id,text,expires_at)
          values (${author.id},${province},${district},'Reported story',now()+interval '1 day') returning id,public_id`) as [
            typeof target,
          ];
      } else {
        [target] =
          (await database.sql`insert into showcase_items(owner_user_id,title,description,item_type,price_kurus,status,province_id,district_id)
          values (${author.id},'Reported item','Reported item description','second_hand',1000,'active',${province},${district}) returning id,public_id`) as [
            typeof target,
          ];
      }
      const config = {
        group: ['groups', 'suspend_group', 'group_status_history', 'group_id'],
        event: ['events', 'suspend_event', 'event_status_history', 'event_id'],
        organization_profile: [
          'organization_profiles',
          'suspend_organization',
          'organization_status_history',
          'profile_id',
        ],
        ad_campaign: ['ad_campaigns', 'suspend_ad', 'ad_status_history', 'campaign_id'],
        story: ['stories', 'remove_story'],
        showcase_item: ['showcase_items', 'remove_showcase_item'],
      } as const;
      const [table, action] = config[kind];
      const reportId = (
        await moderation.createReport(scope(reporter.id), {
          targetType: kind,
          targetPublicId: target.public_id,
          reasonCode: 'harassment',
        })
      ).report.publicId;
      const resolutionNote = 'İncelenen içerik topluluk kurallarına aykırı bulundu.';
      await moderation.resolveReport(admin, reportId, { action, resolutionNote });
      const [stored] =
        await database.sql`select * from ${database.sql(table)} where id=${target.id}`;
      if (kind === 'story') expect(stored!.deleted_at).not.toBeNull();
      else expect(stored!.status).toBe(kind === 'showcase_item' ? 'removed' : 'suspended');
      const historyConfig = config[kind];
      if (historyConfig.length === 4) {
        const rows =
          await database.sql`select to_status,reason from ${database.sql(historyConfig[2])} where ${database.sql(historyConfig[3])}=${target.id}`;
        expect(rows).toEqual([
          expect.objectContaining({ to_status: 'suspended', reason: resolutionNote }),
        ]);
      }
      const notices =
        await database.sql`select recipient_user_id,body from system_messages where entity_public_id=${reportId}`;
      expect(notices.map((n) => n.recipient_user_id).sort()).toEqual(
        [author.id, reporter.id].sort(),
      );
      expect(notices.every((n) => n.body.includes(resolutionNote))).toBe(true);
      expect((await moderation.report(admin, reportId)).report.status).toBe('resolved');
    },
  );

  async function history(reportId: string) {
    return database.sql`select h.* from moderation_report_history h join moderation_reports r on r.id=h.report_id
      where r.public_id=${reportId} order by h.created_at,h.id`;
  }

  it.each(kinds)(
    '%s: soft deletion preserves body/evidence and fixes every read/preview/unread path',
    async (kind) => {
      const f = await fixture(kind);
      const older = await f.message('a'.repeat(150));
      expect((await f.preview()).lastMessagePreview).toBe('Reported private message');
      expect((await f.preview()).unreadCount).toBe(2);
      const before = await moderation.report(admin, f.reportId);
      const result = await moderation.removeReportedMessage(admin, f.reportId, note);
      expect(moderationReportResponseSchema.parse(result).report).toMatchObject({
        status: 'resolved',
        resolutionCode: 'action_taken',
        resolutionNote: note.resolutionNote,
        assignedAdminUserId: admin.userId,
      });
      expect(result.report.evidence).toEqual(before.report.evidence);
      expect(result.report.evidence).toMatchObject({
        type:
          kind === 'group'
            ? 'group_chat_message'
            : kind === 'event'
              ? 'event_dm_message'
              : 'dm_message',
        messageText: 'Reported private message',
        messageAuthorId: f.sender.id,
      });
      const stored = await f.stored();
      expect(stored).toMatchObject({
        body: 'Reported private message',
        deleted_by_user_id: admin.userId,
      });
      expect(stored.deleted_at).not.toBeNull();
      expect(Number.isFinite(new Date(stored.deleted_at).getTime())).toBe(true);
      for (const viewer of [f.sender.id, f.reader.id]) {
        const read = await f.messages(viewer);
        expect(read.messages.find((m) => m.publicId === older)?.body).toBe('a'.repeat(150));
        if (kind === 'group') {
          expect(read.messages.find((m) => m.publicId === f.target)).toMatchObject({
            body: null,
            deleted: true,
          });
        } else expect(read.messages.some((m) => m.publicId === f.target)).toBe(false);
      }
      expect(await f.preview()).toMatchObject({
        lastMessagePreview: `${'a'.repeat(140)}…`,
        lastMessageAt: '2024-01-01T00:00:00.000Z',
        unreadCount: 1,
      });
      const counts = await messaging.unreadCounts(f.reader.id);
      expect(kind === 'group' ? counts.group : counts.dm).toBe(1);
      if (kind === 'group') {
        expect(await groupChat.unreadCount(f.reader.id)).toBe(1);
        expect((await groupChat.listRooms(f.reader.id)).rooms[0]).toMatchObject({
          lastMessagePreview: `${'a'.repeat(140)}…`,
          unreadCount: 1,
        });
      } else
        expect((await messaging.list(f.reader.id, 20)).conversations[0]).toMatchObject({
          lastMessagePreview: `${'a'.repeat(140)}…`,
          unreadCount: 1,
        });
      expect((await history(f.reportId)).map((h) => h.action)).toEqual([
        'create',
        'remove_message',
      ]);
      expect((await removalRows(f.target))[0]).toMatchObject({
        actor_user_id: admin.userId,
        metadata: {
          reportPublicId: f.reportId,
          resolutionCode: 'action_taken',
          resolutionNote: note.resolutionNote,
        },
      });
      expect((await moderation.mine(f.reader.id, 20)).reports[0]?.evidence).toBeUndefined();
      await expect(f.report()).rejects.toMatchObject({ status: 404 });
      await moderation.removeReportedMessage(admin, await f.report(older), note);
      expect(await f.preview()).toMatchObject({
        lastMessagePreview: null,
        lastMessageAt: null,
        unreadCount: 0,
      });
      expect((await messaging.unreadCounts(f.reader.id)).total).toBe(0);
    },
  );

  it('requires a nonempty bounded note and rejects direct target overrides', () => {
    expect(removeReportedMessageSchema.parse({ resolutionNote: '  Reviewed  ' })).toEqual({
      resolutionNote: 'Reviewed',
    });
    for (const input of [
      {},
      { resolutionNote: ' ' },
      { resolutionNote: 'x'.repeat(2001) },
      { ...note, targetPublicId: randomUUID() },
      { ...note, targetType: 'showcase_message' },
    ]) {
      expect(removeReportedMessageSchema.safeParse(input).success).toBe(false);
    }
  });

  it('reads a legacy reported DM only on an audited super administrator detail request', async () => {
    const f = await fixture('dm');
    await database.sql`update moderation_reports set evidence_json=null where public_id=${f.reportId}`;
    const regional = { ...admin, platformRole: 'district_admin' as const };
    expect((await moderation.report(regional, f.reportId)).report.evidence).toBeUndefined();
    expect((await moderation.report(regional, f.reportId)).report.targetSummary).toBeUndefined();
    const detail = await moderation.report(admin, f.reportId);
    expect(detail.report.evidence).toMatchObject({ messageText: 'Reported private message' });
    const audit =
      await database.sql`select id from admin_audit_events where target_public_id=${f.reportId} and action='report.dm_read'`;
    expect(audit).toHaveLength(1);
  });

  async function expectUntouched(f: Awaited<ReturnType<typeof fixture>>) {
    expect(await f.stored()).toMatchObject({ deleted_at: null, deleted_by_user_id: null });
    expect((await moderation.report(admin, f.reportId)).report.status).toBe('open');
    expect((await history(f.reportId)).map((h) => h.action)).toEqual(['create']);
    expect(await removalRows(f.target)).toHaveLength(0);
  }

  it.each(kinds)(
    '%s: denies non-admins, out-of-scope admins and direct message IDs',
    async (kind) => {
      const f = await fixture(kind);
      await expect(
        moderation.removeReportedMessage(scope(f.reader.id), f.reportId, note),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        moderation.removeReportedMessage(scope(f.sender.id), f.reportId, note),
      ).rejects.toMatchObject({ status: 403 });
      const provinceAdmin = {
        ...admin,
        platformRole: 'province_admin' as const,
        adminProvinceId: otherProvince,
      };
      const districtAdmin = {
        ...admin,
        platformRole: 'district_admin' as const,
        adminDistrictId: siblingDistrict,
      };
      for (const viewer of [provinceAdmin, districtAdmin]) {
        await expect(
          moderation.removeReportedMessage(viewer, f.reportId, note),
        ).rejects.toMatchObject({ status: 404 });
      }
      for (const id of [f.target, randomUUID()]) {
        await expect(moderation.removeReportedMessage(admin, id, note)).rejects.toMatchObject({
          status: 404,
        });
      }
      await expectUntouched(f);
    },
  );

  for (const role of ['province_admin', 'district_admin'] as const) {
    it.each(kinds)(`%s: permits an in-scope ${role} without chat membership`, async (kind) => {
      const f = await fixture(kind);
      // Administrative assignment, not the admin's personal location, controls access.
      const viewer = {
        ...admin,
        platformRole: role,
        provinceId: otherProvince,
        districtId: otherDistrict,
      };
      const result = await moderation.removeReportedMessage(viewer, f.reportId, note);
      expect(result.report.status).toBe('resolved');
      expect((await f.stored()).deleted_by_user_id).toBe(admin.userId);
    });
  }

  async function moveTarget(f: Awaited<ReturnType<typeof fixture>>, p: string, d: string) {
    if (f.kind === 'dm') {
      await database.sql`update user_locations set province_id=${p}, district_id=${d}
        where user_id=${f.sender.id} and is_active=true`;
    } else {
      const table = f.kind === 'event' ? 'events' : 'groups';
      await database.sql`update ${database.sql(table)} set province_id=${p}, district_id=${d}
        where id=${f.eventId ?? f.groupId}`;
    }
  }

  it.each(kinds)(
    '%s: rechecks current target location, not just the report snapshot',
    async (kind) => {
      const f = await fixture(kind);
      await moveTarget(f, province, siblingDistrict);
      await expect(
        moderation.removeReportedMessage(
          { ...admin, platformRole: 'district_admin' },
          f.reportId,
          note,
        ),
      ).rejects.toMatchObject({ status: 404 });
      await moveTarget(f, otherProvince, otherDistrict);
      await expect(
        moderation.removeReportedMessage(
          { ...admin, platformRole: 'province_admin' },
          f.reportId,
          note,
        ),
      ).rejects.toMatchObject({ status: 404 });
      // Moving the target into another admin's scope does not grant access to the old report.
      await expect(
        moderation.removeReportedMessage(
          { ...admin, platformRole: 'province_admin', adminProvinceId: otherProvince },
          f.reportId,
          note,
        ),
      ).rejects.toMatchObject({ status: 404 });
      await expectUntouched(f);
      expect((await moderation.removeReportedMessage(admin, f.reportId, note)).report.status).toBe(
        'resolved',
      );
    },
  );

  it.each(kinds)('%s: concurrent retries preserve the first removal decision', async (kind) => {
    const f = await fixture(kind);
    const otherAdmin = scope((await user()).id, 'super_admin');
    const results = await Promise.all([
      moderation.removeReportedMessage(admin, f.reportId, note),
      moderation.removeReportedMessage(otherAdmin, f.reportId, {
        resolutionNote: 'Second decision',
      }),
    ]);
    expect(results[1]).toEqual(results[0]);
    const stored = await f.stored();
    expect(results[0]!.report).toMatchObject({
      status: 'resolved',
      assignedAdminUserId: stored.deleted_by_user_id,
    });
    expect(await moderation.removeReportedMessage(otherAdmin, f.reportId, note)).toEqual(
      results[0],
    );
    expect(await f.stored()).toEqual(stored);
    expect((await history(f.reportId)).map((h) => h.action)).toEqual(['create', 'remove_message']);
    expect(await removalRows(f.target)).toHaveLength(1);
  });

  it.each(kinds)(
    '%s: an already removed target closes the report without changing the original remover',
    async (kind) => {
      const f = await fixture(kind);
      await database.sql`update ${database.sql(f.table)} set deleted_at=now(), deleted_by_user_id=${f.sender.id}
        where public_id=${f.target}`;
      const stored = await f.stored();
      const result = await moderation.removeReportedMessage(admin, f.reportId, note);
      expect(result.report.status).toBe('resolved');
      expect(await f.stored()).toEqual(stored);
      expect((await history(f.reportId)).map((h) => h.action)).toEqual([
        'create',
        'remove_message',
      ]);
      expect(await removalRows(f.target)).toHaveLength(1);
      expect(await moderation.removeReportedMessage(admin, f.reportId, note)).toEqual(result);
    },
  );

  it.each(kinds)('%s: closed reports cannot be used to remove a message', async (kind) => {
    for (const status of ['dismissed', 'resolved'] as const) {
      const f = await fixture(kind);
      if (status === 'dismissed')
        await moderation.dismissReport(admin, f.reportId, { resolutionCode: 'no_violation' });
      else
        await moderation.resolveReport(admin, f.reportId, {
          action: 'warn_user',
          resolutionNote: 'Kural ihlali nedeniyle uyarı verildi.',
        });
      const before = await moderation.report(admin, f.reportId);
      const beforeHistory = await history(f.reportId);
      await expect(moderation.removeReportedMessage(admin, f.reportId, note)).rejects.toMatchObject(
        { status: 409 },
      );
      expect(await moderation.report(admin, f.reportId)).toEqual(before);
      expect(await history(f.reportId)).toEqual(beforeHistory);
      expect((await f.stored()).deleted_at).toBeNull();
      expect(await removalRows(f.target)).toHaveLength(0);
    }
  });

  it.each(kinds)(
    '%s: audit insert failure rolls back deletion, resolution and history',
    async (kind) => {
      const f = await fixture(kind);
      const before = await moderation.report(admin, f.reportId);
      // Fail at the audit boundary inside the real transaction, without changing
      // shared database objects or affecting any other service instance.
      const audit = vi
        .spyOn(
          moderation as unknown as { auditInTx(sql: TransactionSql): Promise<void> },
          'auditInTx',
        )
        .mockImplementationOnce(async (sql) => {
          await sql`select 1 / 0`;
        });
      try {
        await expect(
          moderation.removeReportedMessage(admin, f.reportId, note),
        ).rejects.toMatchObject({ code: '22012' });
        await expectUntouched(f);
        expect(await moderation.report(admin, f.reportId)).toEqual(before);
      } finally {
        audit.mockRestore();
      }
      expect((await moderation.removeReportedMessage(admin, f.reportId, note)).report.status).toBe(
        'resolved',
      );
    },
  );
});
