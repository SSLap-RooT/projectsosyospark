import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDatabaseClient, seedTurkiyeLocations } from '@sosyospark/database';
import {
  broadcastSchema,
  broadcastsResponseSchema,
  contactTicketsResponseSchema,
  manualAdsResponseSchema,
} from '@sosyospark/contracts';
import { AdsService } from '../ads/ads.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ManualAdsService } from '../ads/manual-ads.service.js';
import { DirectPurchasesService } from '../finance/direct-purchases.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { SupportService } from './support.service.js';

// Explicit opt-in; this suite applies migrations and creates fixtures only in its disposable DB.
const url = process.env.SUPPORT_TEST_DATABASE_URL;
if (
  url &&
  (new URL(url).hostname !== '127.0.0.1' ||
    new URL(url).pathname !== '/support_task_test' ||
    !new URL(url).port ||
    new URL(url).port === '5432')
) {
  throw new Error('ISOLATED_SUPPORT_TEST_DATABASE_REQUIRED');
}
let db: ReturnType<typeof createDatabaseClient>;
let support: SupportService;
const storage = {
  getObject: vi.fn(),
  putObject: vi.fn(),
  deleteObject: vi.fn().mockResolvedValue(undefined),
};
let manual: ManualAdsService;
let ads: AdsService;
let admin: string;
let member: string;
let suspended: string;
let regional: string;
let scope: ViewerScope;
let otherDistrict: string;
let otherProvince: string;
let otherProvinceDistrict: string;

async function user(status = 'active') {
  const email = `${randomUUID()}@example.test`;
  const [row] =
    await db.sql`insert into users(email, normalized_email, status) values (${email}, ${email}, ${status}) returning id`;
  return row!.id as string;
}

async function business(
  provinceId = scope.provinceId,
  districtId = scope.districtId,
  active = true,
) {
  const [org] = await db.sql`insert into organizations(type, legal_name, status, owner_user_id)
    values ('business', 'Support test business', 'active', ${member}) returning id`;
  const [profile] =
    await db.sql`insert into organization_profiles(organization_id, slug, display_name, description, province_id, district_id, address_text, status)
    values (${org!.id}, ${randomUUID()}, 'Support test venue', 'Local business', ${provinceId}, ${districtId}, 'Test address', ${active ? 'active' : 'pending_approval'}) returning id, public_id`;
  return { id: profile!.id as string, publicId: profile!.public_id as string };
}

describe.skipIf(!url)('manual ads, contact and broadcast integration', () => {
  beforeAll(async () => {
    db = createDatabaseClient({ connectionString: url! });
    support = new SupportService(db);
    manual = new ManualAdsService(db, storage as never, { POST_MEDIA_MAX_BYTES: 1000000 } as never);
    ads = new AdsService(
      db,
      {} as never,
      storage as never,
      {} as never,
      new NotificationsService(db, { emit() {} } as never),
    );
    await migrate(db.db, {
      migrationsFolder: fileURLToPath(
        new URL('../../../../packages/database/drizzle', import.meta.url),
      ),
    });
    await seedTurkiyeLocations(db);
    admin = await user();
    member = await user();
    suspended = await user('suspended');
    regional = await user();
    const [location] =
      await db.sql`select p.id as province_id, d.id as district_id from provinces p join districts d on d.province_id = p.id where p.slug = 'antalya' and d.slug = 'muratpasa'`;
    const [district] =
      await db.sql`select id from districts where province_id = ${location!.province_id} and slug = 'kepez'`;
    const [other] =
      await db.sql`select p.id as province_id, d.id as district_id from provinces p join districts d on d.province_id = p.id where p.slug = 'izmir' limit 1`;
    otherDistrict = district!.id;
    otherProvince = other!.province_id;
    otherProvinceDistrict = other!.district_id;
    scope = {
      userId: member,
      provinceId: location!.province_id,
      districtId: location!.district_id,
      provinceSlug: 'antalya',
      districtSlug: 'muratpasa',
      platformRole: 'standard_user',
      adminProvinceId: null,
      adminDistrictId: null,
      locationChangedAt: new Date(),
      nextLocationChangeAt: new Date(),
    };
    await db.sql`insert into platform_role_assignments(user_id, role) values (${admin}, 'super_admin')`;
    await db.sql`insert into platform_role_assignments(user_id, role, province_id) values (${regional}, 'province_admin', ${scope.provinceId})`;
  });
  afterAll(async () => {
    await db?.close();
  });

  it('requires an active super admin for all management operations', async () => {
    for (const actor of [member, regional, suspended]) {
      await expect(support.broadcasts(actor)).rejects.toMatchObject({ status: 403 });
      await expect(support.tickets(actor)).rejects.toMatchObject({ status: 403 });
      await expect(manual.businesses(actor)).rejects.toMatchObject({ status: 403 });
      await expect(
        support.broadcast(actor, {
          subject: 'No access',
          body: 'Must not send',
          confirmed: true,
          idempotencyKey: randomUUID(),
        }),
      ).rejects.toMatchObject({ status: 403 });
    }
  });

  it('persists contact requests and audits resolution', async () => {
    const ticket = await support.contact(member, {
      topic: 'advertising',
      subject: 'Advertising inquiry',
      body: 'Please contact our business.',
    });
    const queue = contactTicketsResponseSchema.parse(await support.tickets(admin));
    expect(queue.tickets.find((row) => row.publicId === ticket!.publicId)).toMatchObject({
      resolved: false,
      topic: 'advertising',
    });
    await expect(support.resolve(member, ticket!.publicId, true)).rejects.toMatchObject({
      status: 403,
    });
    await support.resolve(admin, ticket!.publicId, true);
    const [audit] =
      await db.sql`select action from admin_audit_events where target_public_id = ${ticket!.publicId}`;
    expect(audit!.action).toBe('contact.resolve');
  });

  it('isolates ticket lists, threads, replies and cursors by owner', async () => {
    const owner = await user();
    const stranger = await user();
    const ticket = (await support.contact(owner, {
      topic: 'support',
      subject: 'Private request',
      body: 'Only my account may read this.',
    }))!;
    const id = ticket.publicId as string;
    expect((await support.thread(owner, id)).ticket.subject).toBe('Private request');
    expect((await support.tickets(stranger, { limit: 20 }, false)).tickets).toEqual([]);
    expect((await support.tickets(stranger, { limit: 20, cursor: id }, false)).tickets).toEqual([]);
    await expect(support.thread(stranger, id)).rejects.toMatchObject({ status: 404 });
    await expect(
      support.reply(stranger, id, { body: 'Intrusion', idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ status: 404 });
    for (const actor of [member, regional, suspended]) {
      await expect(support.thread(actor, id, true)).rejects.toMatchObject({ status: 403 });
      await expect(
        support.reply(
          actor,
          id,
          { body: 'Unauthorized admin reply', idempotencyKey: randomUUID() },
          true,
        ),
      ).rejects.toMatchObject({ status: 403 });
    }
    expect((await support.thread(admin, id, true)).replies).toEqual([]);
  });

  it('deduplicates concurrent replies and delivers an admin reply atomically', async () => {
    const ticket = (await support.contact(member, {
      topic: 'support',
      subject: 'Reply test',
      body: 'Please help.',
    }))!;
    const id = ticket.publicId as string;
    const input = { body: 'We have investigated your request.', idempotencyKey: randomUUID() };
    await Promise.all([
      support.reply(admin, id, input, true),
      support.reply(admin, id, input, true),
    ]);
    const thread = await support.thread(member, id);
    expect(thread.replies).toHaveLength(1);
    expect(thread.replies[0]).toMatchObject({ body: input.body, fromAdmin: true });
    const messages =
      await db.sql`select public_id, recipient_user_id, cta_path from system_messages where entity_type = 'contact_ticket' and entity_public_id = ${id}`;
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      recipient_user_id: member,
      cta_path: `/yardim?ticket=${id}#tickets`,
    });
    expect(
      await db.sql`select id from notifications where entity_public_id = ${messages[0]!.public_id}`,
    ).toHaveLength(1);
    expect(
      await db.sql`select id from admin_audit_events where target_public_id = ${id} and action = 'contact.reply'`,
    ).toHaveLength(1);
    await expect(
      support.reply(admin, id, { ...input, body: 'Different reply' }, true),
    ).rejects.toMatchObject({ status: 409 });
    const other = (await support.contact(member, {
      topic: 'support',
      subject: 'Other ticket',
      body: 'Another request.',
    }))!;
    await expect(support.reply(admin, other.publicId as string, input, true)).rejects.toMatchObject(
      { status: 409 },
    );
    await support.resolve(admin, id, true);
    await expect(
      support.reply(member, id, { body: 'New reply', idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ status: 409, response: { code: 'CONTACT_CLOSED' } });
    await support.reply(admin, id, input, true);
    await support.resolve(admin, id, false);
    await support.reply(member, id, { body: 'Thank you', idempotencyKey: randomUUID() });
    expect((await support.thread(member, id)).replies).toHaveLength(2);
  });

  it('rolls back the ticket reply, audit and inbox message if notification insertion fails', async () => {
    const ticket = (await support.contact(member, {
      topic: 'support',
      subject: 'Ticket rollback',
      body: 'Atomic reply test.',
    }))!;
    const id = ticket.publicId as string;
    const before = (await support.thread(member, id)).ticket.updatedAt;
    await db.sql.unsafe(
      `CREATE FUNCTION ticket_test_reject_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test notification failure'; END $$; CREATE TRIGGER ticket_test_failure BEFORE INSERT ON notifications FOR EACH STATEMENT EXECUTE FUNCTION ticket_test_reject_notification();`,
    );
    try {
      await expect(
        support.reply(admin, id, { body: 'Must roll back', idempotencyKey: randomUUID() }, true),
      ).rejects.toThrow();
    } finally {
      await db.sql.unsafe(
        'DROP TRIGGER ticket_test_failure ON notifications; DROP FUNCTION ticket_test_reject_notification();',
      );
    }
    const after = await support.thread(member, id);
    expect(after.replies).toEqual([]);
    expect(after.ticket.updatedAt).toBe(before);
    expect(
      await db.sql`select id from admin_audit_events where target_public_id = ${id}`,
    ).toHaveLength(0);
    expect(
      await db.sql`select public_id from system_messages where entity_public_id = ${id}`,
    ).toHaveLength(0);
  });

  it('allows only super admins to delete inactive ads and records the deletion', async () => {
    const profile = await business();
    const input = {
      organizationProfilePublicId: profile.publicId,
      title: 'Deletion test',
      body: 'An old advertisement',
      active: true,
      targetScope: 'district' as const,
    };
    const ad = await manual.save(admin, input);
    for (const actor of [member, regional, suspended]) {
      await expect(manual.remove(actor, ad.publicId)).rejects.toMatchObject({ status: 403 });
    }
    await expect(manual.remove(admin, ad.publicId)).rejects.toMatchObject({
      status: 409,
      response: { code: 'AD_STILL_ACTIVE' },
    });
    await manual.save(admin, { ...input, active: false }, ad.publicId);
    await db.sql`update manual_ads set image_storage_key = 'delete-desktop', image_mobile_storage_key = 'delete-mobile' where public_id = ${ad.publicId}`;
    await manual.remove(admin, ad.publicId);
    expect(
      await db.sql`select public_id from manual_ads where public_id = ${ad.publicId}`,
    ).toHaveLength(0);
    expect(
      await db.sql`select id from admin_audit_events where target_public_id = ${ad.publicId} and action = 'manual_ad.delete'`,
    ).toHaveLength(1);
    expect(storage.deleteObject).toHaveBeenCalledWith('delete-desktop');
    expect(storage.deleteObject).toHaveBeenCalledWith('delete-mobile');
    await expect(manual.remove(admin, ad.publicId)).rejects.toMatchObject({ status: 404 });
  });

  it('atomically sends one inbox message and notification to each active user under concurrent retries', async () => {
    const before = broadcastsResponseSchema.parse(await support.broadcasts(admin));
    const input = {
      subject: 'Platform notice',
      body: 'Important platform information.',
      confirmed: true as const,
      idempotencyKey: randomUUID(),
    };
    const [firstRaw, secondRaw] = await Promise.all([
      support.broadcast(admin, input),
      support.broadcast(admin, input),
    ]);
    const first = broadcastSchema.parse(firstRaw);
    const second = broadcastSchema.parse(secondRaw);
    expect(first.publicId).toBe(second.publicId);
    expect(first.recipientCount).toBe(before.audienceCount);
    const inboxes =
      await db.sql`select recipient_user_id, public_id from system_messages where entity_public_id = ${first.publicId}`;
    expect(inboxes).toHaveLength(before.audienceCount);
    expect(new Set(inboxes.map((row) => row.recipient_user_id)).size).toBe(before.audienceCount);
    expect(inboxes.some((row) => row.recipient_user_id === suspended)).toBe(false);
    const [count] =
      await db.sql`select count(*)::int as count from notifications n join system_messages m on m.public_id = n.entity_public_id where m.entity_public_id = ${first.publicId}`;
    expect(count!.count).toBe(before.audienceCount);
    const audit =
      await db.sql`select id from admin_audit_events where target_public_id = ${first.publicId}`;
    expect(audit).toHaveLength(1);
    await expect(
      support.broadcast(admin, { ...input, body: 'Different content' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('rolls back history and all messages when notification insertion fails', async () => {
    const input = {
      subject: 'Rollback probe',
      body: 'Must never be delivered',
      confirmed: true as const,
      idempotencyKey: randomUUID(),
    };
    // Temporary fault injection is confined to this explicit disposable database.
    await db.sql.unsafe(
      `CREATE FUNCTION support_test_reject_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test notification failure'; END $$; CREATE TRIGGER support_test_failure BEFORE INSERT ON notifications FOR EACH STATEMENT EXECUTE FUNCTION support_test_reject_notification();`,
    );
    try {
      await expect(support.broadcast(admin, input)).rejects.toThrow();
    } finally {
      await db.sql.unsafe(
        'DROP TRIGGER support_test_failure ON notifications; DROP FUNCTION support_test_reject_notification();',
      );
    }
    const history =
      await db.sql`select public_id from system_message_broadcasts where idempotency_key = ${input.idempotencyKey}`;
    const messages =
      await db.sql`select public_id from system_messages where subject = ${input.subject}`;
    expect(history).toHaveLength(0);
    expect(messages).toHaveLength(0);
  });

  it('serializes broadcasts from different admins without recipient foreign-key deadlocks', async () => {
    const secondAdmin = await user();
    await db.sql`insert into platform_role_assignments(user_id, role) values (${secondAdmin}, 'super_admin')`;
    const input = {
      subject: 'Concurrent admins',
      body: 'Independent announcements',
      confirmed: true as const,
      idempotencyKey: randomUUID(),
    };
    const results = await Promise.all([
      support.broadcast(admin, input),
      support.broadcast(secondAdmin, input),
    ]);
    const first = broadcastSchema.parse(results[0]);
    const second = broadcastSchema.parse(results[1]);
    expect(first.publicId).not.toBe(second.publicId);
    expect(first.recipientCount).toBe(second.recipientCount);
  });

  it('selects one ad per region without filling empty province slots with district ads', async () => {
    const eligible: string[] = [];
    for (let index = 0; index < 3; index++) {
      const profile = await business();
      const result = await manual.save(admin, {
        organizationProfilePublicId: profile.publicId,
        title: `Local ad ${index}`,
        body: 'A local offer',
        targetScope: 'district',
        active: true,
      });
      eligible.push(result.publicId);
    }
    for (const [provinceId, districtId, active] of [
      [scope.provinceId, otherDistrict, true],
      [otherProvince, otherProvinceDistrict, true],
      [scope.provinceId, scope.districtId, false],
    ] as const) {
      const profile = await business(provinceId, districtId);
      await manual.save(admin, {
        organizationProfilePublicId: profile.publicId,
        title: 'Hidden ad',
        body: 'Not eligible here',
        targetScope: 'district',
        active,
      });
    }
    const seen = new Set<string>();
    for (let index = 0; index < 40; index++) {
      const selected = await ads.placementForScope(scope, 50);
      expect(selected).toHaveLength(1);
      expect(selected[0]?.targetScope).toBe('district');
      for (const ad of selected) {
        expect(eligible).toContain(ad.publicId);
        seen.add(ad.publicId);
      }
    }
    expect(seen.size).toBe(3);
    const list = manualAdsResponseSchema.parse(
      await manual.list({ ...scope, userId: admin, platformRole: 'super_admin' }),
    );
    expect(list.ads.length).toBeGreaterThanOrEqual(6);
    const first = list.ads.find((ad) => ad.publicId === eligible[0])!;
    await expect(
      manual.save(admin, {
        organizationProfilePublicId: first.organizationProfilePublicId,
        title: 'Duplicate',
        body: 'Duplicate advertiser',
        active: true,
        targetScope: 'district',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const inactive = await business(scope.provinceId, scope.districtId, false);
    await expect(
      manual.save(admin, {
        organizationProfilePublicId: inactive.publicId,
        title: 'Invalid',
        body: 'Inactive business',
        active: true,
        targetScope: 'district',
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('enforces province-wide targeting and image geography', async () => {
    const profile = await business(scope.provinceId, otherDistrict);
    const input = {
      organizationProfilePublicId: profile.publicId,
      title: 'Province ad',
      body: 'Across the province',
      active: true,
      targetScope: 'province' as const,
    };
    const ad = await manual.save(admin, input);
    await db.sql`update manual_ads set active = false where public_id <> ${ad.publicId}`;
    expect((await ads.placementForScope(scope)).map((row) => row.publicId)).toEqual([ad.publicId]);
    await db.sql`update manual_ads set image_storage_key = 'test-only-image' where public_id = ${ad.publicId}`;
    await manual.image(scope, ad.publicId, false);
    expect(storage.getObject).toHaveBeenCalledWith('test-only-image');
    await expect(
      manual.image(
        { ...scope, provinceId: otherProvince, districtId: otherProvinceDistrict },
        ad.publicId,
        false,
      ),
    ).rejects.toMatchObject({ status: 404 });
    await manual.save(admin, { ...input, active: false }, ad.publicId);
    expect(await ads.placementForScope(scope)).toEqual([]);
  });

  it('isolates regional ad lists and external district ads while reserving mutations for super admin', async () => {
    await db.sql`update manual_ads set active = false`;
    const input = {
      title: 'External local ad',
      body: 'Only this district',
      targetScope: 'district' as const,
      provinceId: scope.provinceId,
      districtId: scope.districtId,
      targetUrl: 'https://example.test/ad',
      active: true,
    };
    const local = await manual.save(admin, input);
    const neighbor = await manual.save(admin, { ...input, districtId: otherDistrict });
    const provincial = await manual.save(admin, {
      ...input,
      targetScope: 'province',
      districtId: null,
    });
    const elsewhere = await manual.save(admin, {
      ...input,
      provinceId: otherProvince,
      districtId: otherProvinceDistrict,
    });
    const provinceScope: ViewerScope = {
      ...scope,
      userId: regional,
      platformRole: 'province_admin',
      adminProvinceId: scope.provinceId,
    };
    const districtScope: ViewerScope = {
      ...provinceScope,
      platformRole: 'district_admin',
      adminDistrictId: scope.districtId,
    };
    const provinceList = manualAdsResponseSchema
      .parse(await manual.list(provinceScope))
      .ads.map((ad) => ad.publicId);
    expect(provinceList).toEqual(
      expect.arrayContaining([local.publicId, neighbor.publicId, provincial.publicId]),
    );
    expect(provinceList).not.toContain(elsewhere.publicId);
    const districtList = manualAdsResponseSchema
      .parse(await manual.list(districtScope))
      .ads.map((ad) => ad.publicId);
    expect(districtList).toContain(local.publicId);
    expect(districtList).not.toEqual(expect.arrayContaining([neighbor.publicId]));
    expect(districtList).not.toContain(provincial.publicId);
    expect(districtList).not.toContain(elsewhere.publicId);
    await expect(manual.list(scope)).rejects.toMatchObject({ status: 403 });
    await expect(manual.save(regional, input)).rejects.toMatchObject({ status: 403 });
    await expect(manual.remove(regional, local.publicId)).rejects.toMatchObject({ status: 403 });
    await expect(
      manual.upload(regional, local.publicId, Buffer.from('test')),
    ).rejects.toMatchObject({ status: 403 });
    await expect(ads.approve(districtScope, local.publicId)).rejects.toMatchObject({ status: 403 });
    await expect(
      manual.save(admin, { ...input, districtId: otherProvinceDistrict }),
    ).rejects.toMatchObject({ status: 400 });
    const delivery = await ads.placementForScope(scope);
    expect(delivery.map((ad) => ad.publicId)).toEqual([provincial.publicId, local.publicId]);
    await db.sql`update manual_ads set active = false where public_id in (${local.publicId}, ${neighbor.publicId})`;
    expect((await ads.placementForScope(scope)).map((ad) => ad.publicId)).toEqual([
      provincial.publicId,
    ]);
    await db.sql`update manual_ads set image_storage_key = 'external-only' where public_id = ${local.publicId}`;
    await manual.image(districtScope, local.publicId, false);
    await expect(
      manual.image({ ...scope, districtId: otherDistrict }, local.publicId, false),
    ).rejects.toMatchObject({ status: 404 });
    await db.sql`update manual_ads set active = true where public_id = ${local.publicId}`;
    await expect(
      manual.image(
        {
          ...scope,
          provinceId: otherProvince,
          districtId: otherProvinceDistrict,
          provinceSlug: 'izmir',
        },
        local.publicId,
        false,
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('rejects automatic ad creation and payment before touching providers', async () => {
    await expect(ads.create(member, {} as never)).rejects.toMatchObject({ status: 410 });
    const provider = { initialize: vi.fn() };
    const purchases = new DirectPurchasesService(db, {} as never, {} as never, provider as never);
    await expect(
      purchases.create(
        member,
        {
          purpose: 'ad_purchase',
          campaignPublicId: randomUUID(),
          idempotencyKey: randomUUID(),
          iyzicoBuyer: {
            identityNumber: '11111111111',
            gsmNumber: '+905551112233',
            registrationAddress: 'Test billing address',
          },
        } as never,
        {} as never,
      ),
    ).rejects.toMatchObject({ status: 410 });
    expect(provider.initialize).not.toHaveBeenCalled();
  });
});
