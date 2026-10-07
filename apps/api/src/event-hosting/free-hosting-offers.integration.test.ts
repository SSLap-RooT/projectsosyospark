import { NotificationsService } from '../notifications/notifications.service.js';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient, seedTurkiyeLocations } from '@sosyospark/database';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { EventsRepository } from '../events/events.repository.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventHostingService } from './event-hosting.service.js';

const env = loadDatabaseEnv(process.env);
const database = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 2 });
const notifications = new NotificationsService(database, {
  emit() {},
} as unknown as ConstructorParameters<typeof NotificationsService>[1]);
const service = new EventHostingService(
  database,
  new FinancialLedgerService(database),
  notifications,
);
const eventsRepository = new EventsRepository(database, notifications);

type LocationFixture = {
  provinceId: string;
  districtId: string;
  provinceSlug: string;
  districtSlug: string;
  eventCategoryId: string;
  groupCategoryId: string;
};

function memberScope(userId: string, location: LocationFixture): ViewerScope {
  const changedAt = new Date();
  return {
    userId,
    provinceId: location.provinceId,
    districtId: location.districtId,
    provinceSlug: location.provinceSlug,
    districtSlug: location.districtSlug,
    locationChangedAt: changedAt,
    nextLocationChangeAt: new Date(changedAt.getTime() + 30 * 86_400_000),
    platformRole: 'standard_user',
    adminProvinceId: null,
    adminDistrictId: null,
  };
}

async function baseFixtures() {
  await seedTurkiyeLocations(database);
  const [location] = await database.sql<LocationFixture[]>`
    select p.id as "provinceId", d.id as "districtId", p.slug as "provinceSlug",
      d.slug as "districtSlug", ec.id as "eventCategoryId", gc.id as "groupCategoryId"
    from provinces p
    join lateral (
      select id, slug from districts where province_id = p.id order by id limit 1
    ) d on true
    join lateral (
      select id from event_categories where active = true order by position, id limit 1
    ) ec on true
    join lateral (
      select id from group_categories where active = true order by position, id limit 1
    ) gc on true
    order by p.id
    limit 1
  `;
  if (!location) throw new Error('FREE_HOSTING_TEST_REQUIRES_LOCATION_AND_CATEGORIES');

  const admin = { userId: await createUser('free-host-admin'), changedAt: new Date() };
  await database.sql`
    insert into platform_role_assignments (user_id, role, active)
    values (${admin.userId}, 'super_admin', true)
  `;
  const changedAt = new Date(admin.changedAt);
  const adminScope: ViewerScope = {
    ...memberScope(admin.userId, location),
    locationChangedAt: changedAt,
    nextLocationChangeAt: new Date(changedAt.getTime() + 30 * 86_400_000),
    platformRole: 'super_admin',
  };
  return { location, adminScope };
}

async function createUser(label: string) {
  const unique = `${label}-${crypto.randomUUID()}`;
  const [user] = await database.sql<{ id: string }[]>`
    insert into users (email, normalized_email, status)
    values (${`${unique}@example.test`}, ${`${unique}@example.test`}, 'active')
    returning id
  `;
  if (!user) throw new Error('FREE_HOSTING_TEST_USER_CREATE_FAILED');
  return user.id;
}

async function createBusiness(
  ownerUserId: string,
  location: LocationFixture,
  label: string,
  capacity: number,
  hasInternet: boolean,
) {
  const slug = `free-host-${label}-${crypto.randomUUID()}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  const [organization] = await database.sql<{ id: string }[]>`
    insert into organizations (type, legal_name, status, owner_user_id, approved_at)
    values ('business', ${`Business ${label}`}, 'active', ${ownerUserId}, now())
    returning id
  `;
  if (!organization) throw new Error('FREE_HOSTING_TEST_ORGANIZATION_CREATE_FAILED');
  const [profile] = await database.sql<{ id: string; publicId: string }[]>`
    insert into organization_profiles (
      organization_id, slug, display_name, description, province_id, district_id,
      address_text, status, approved_at, verified, max_capacity, has_internet,
      has_air_conditioning, facilities_updated_at
    ) values (
      ${organization.id}, ${slug}, ${`Venue ${label}`}, 'Public venue profile.',
      ${location.provinceId}, ${location.districtId}, ${`Public address ${label}`},
      'active', now(), true, ${capacity}, ${hasInternet}, true, now()
    ) returning id, public_id as "publicId"
  `;
  if (!profile) throw new Error('FREE_HOSTING_TEST_PROFILE_CREATE_FAILED');
  await database.sql`
    insert into organization_memberships (organization_id, user_id, role, status, approved_at)
    values (${organization.id}, ${ownerUserId}, 'owner', 'active', now())
  `;
  return profile;
}

async function createEvent(params: {
  location: LocationFixture;
  organizerType: 'group' | 'platform_admin';
  organizerId: string;
  startsAt: string;
  endsAt: string;
  title: string;
}) {
  const [event] = await database.sql<{ id: string; publicId: string; slug: string }[]>`
    insert into events (
      slug, title, summary, description, category_id, organizer_type,
      organizer_user_id, organizer_group_id, province_id, district_id, scope,
      status, published_at, hosting_mode, is_free, capacity, starts_at, ends_at,
      registration_deadline, venue_name, participant_notes, contact_name, contact_email
    ) values (
      ${`free-host-event-${crypto.randomUUID()}`}, ${params.title}, 'Public event summary',
      'Public information that an eligible venue may use to prepare its offer.',
      ${params.location.eventCategoryId}, ${params.organizerType},
      ${params.organizerType === 'platform_admin' ? params.organizerId : null},
      ${params.organizerType === 'group' ? params.organizerId : null},
      ${params.location.provinceId}, ${params.location.districtId}, 'district',
      'published', now(), 'hosting_offers', true, 6, ${params.startsAt}, ${params.endsAt},
      ${new Date(new Date(params.startsAt).getTime() - 86_400_000).toISOString()}, null,
      'PRIVATE_PARTICIPANT_NOTE', 'PRIVATE_CONTACT_NAME', 'private-contact@example.test'
    ) returning id, public_id as "publicId", slug
  `;
  if (!event) throw new Error('FREE_HOSTING_TEST_EVENT_CREATE_FAILED');
  return event;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Run the real service transaction, but hold its commit so another connection
// can be observed waiting on PostgreSQL's event row lock.
function holdNextCommit(client: DatabaseClient) {
  const written = deferred();
  const release = deferred();
  let held = false;
  const sql = new Proxy(client.sql, {
    get(target, property, receiver) {
      if (property !== 'begin') return Reflect.get(target, property, receiver);
      return (callback: (transaction: TransactionSql) => Promise<unknown>) =>
        target.begin(async (transaction) => {
          const result = await callback(transaction);
          if (!held) {
            held = true;
            written.resolve();
            await release.promise;
          }
          return result;
        });
    },
  });
  return { client: { ...client, sql }, written: written.promise, release: release.resolve };
}

async function groupEventFixture(title: string) {
  const { location, adminScope } = await baseFixtures();
  const managerId = await createUser('race-manager');
  const [group] = await database.sql<{ id: string }[]>`
    insert into groups (slug, name, description, category_id, creator_user_id,
      province_id, district_id, scope, status, member_count, approved_at)
    values (${`race-group-${crypto.randomUUID()}`}, 'Race test group',
      'A group for concurrent hosting tests.', ${location.groupCategoryId}, ${managerId},
      ${location.provinceId}, ${location.districtId}, 'district', 'active', 1, now())
    returning id
  `;
  if (!group) throw new Error('RACE_TEST_GROUP_MISSING');
  await database.sql`insert into group_memberships (group_id, user_id, role, status)
    values (${group.id}, ${managerId}, 'owner', 'active')`;
  const event = await createEvent({
    location,
    organizerType: 'group',
    organizerId: group.id,
    startsAt: '2036-09-20T12:00:00.000Z',
    endsAt: '2036-09-20T14:00:00.000Z',
    title,
  });
  const businessOwnerId = await createUser('race-business');
  const profile = await createBusiness(businessOwnerId, location, title, 12, true);
  return {
    event,
    profile,
    adminScope,
    managerScope: memberScope(managerId, location),
    businessScope: memberScope(businessOwnerId, location),
  };
}

async function expectEditBlockedByUncommittedWrite(params: {
  event: { id: string; slug: string };
  scope: ViewerScope;
  write: (service: EventHostingService) => Promise<unknown>;
}) {
  const writer = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 1 });
  const editor = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 1 });
  const held = holdNextCommit(writer);
  const hosting = new EventHostingService(
    held.client,
    new FinancialLedgerService(held.client),
    notifications,
  );
  const repository = new EventsRepository(editor, notifications);
  let write: Promise<unknown> | undefined;
  let edit: Promise<unknown> | undefined;
  try {
    const [writerConnection] = await writer.sql<{ pid: number }[]>`select pg_backend_pid() as pid`;
    const [editorConnection] = await editor.sql<{ pid: number }[]>`select pg_backend_pid() as pid`;
    if (!writerConnection || !editorConnection) throw new Error('RACE_TEST_CONNECTION_MISSING');
    write = params.write(hosting);
    // Attach rejection handling before starting the competing operation.
    void write.catch(() => {});
    await Promise.race([
      held.written,
      write.then(() => {
        throw new Error('WRITE_DID_NOT_PAUSE');
      }),
    ]);
    edit = repository.updateEvent(
      params.event.slug,
      {
        startsAt: new Date('2036-09-20T12:30:00.000Z'),
        capacity: 5,
      },
      params.scope,
      new Date(),
    );
    void edit.catch(() => {});
    await expect
      .poll(
        async () => {
          const [row] = await database.sql<{ blocked: boolean }[]>`
        select ${writerConnection.pid} = any(pg_blocking_pids(${editorConnection.pid})) as blocked
      `;
          return row?.blocked;
        },
        { timeout: 5000, interval: 20 },
      )
      .toBe(true);
    held.release();
    await write;
    await expect(edit).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_EDIT_LOCKED' } });
    const [stored] = await database.sql<{ startsAt: Date | string; capacity: number }[]>`
      select starts_at as "startsAt", capacity from events where id = ${params.event.id}
    `;
    expect(stored).toBeDefined();
    expect(new Date(stored!.startsAt).toISOString()).toBe('2036-09-20T12:00:00.000Z');
    expect(stored?.capacity).toBe(6);
  } finally {
    held.release();
    await Promise.allSettled([write, edit]);
    await editor.close();
    await writer.close();
  }
}

afterAll(async () => {
  await database.close();
});

describe('free hosting offers', () => {
  it('keeps the original offer and requirements when an open process returns to draft for correction', async () => {
    const fixture = await groupEventFixture('Open process correction');
    const round = await service.createRound(fixture.managerScope, {
      eventPublicId: fixture.event.publicId,
      mode: 'hosting_offers',
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
      minimumCapacity: 6,
      requiredFacilities: { hasInternet: true },
    });
    await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' });
    await service.openRound(fixture.managerScope, round.publicId, {});
    const offered = await service.submitOffer(fixture.businessScope, round.publicId, {
      businessProfilePublicId: fixture.profile.publicId,
      participantBenefit: 'Katılımcılara çay ikramı.',
      reservedCapacity: 6,
      relevantOfferTerms: { seating: 'quiet room' },
    });
    await database.sql`update event_auctions set approval_status = 'pending_approval'
      where public_id = ${round.publicId}`;
    const corrected = await service.reviewRound(fixture.adminScope, round.publicId, {
      decision: 'request-changes',
      reason: 'Teklif kapanışını bir saat uzatın.',
    });
    expect(corrected).toMatchObject({
      status: 'draft',
      approvalStatus: 'changes_requested',
      requirementsLocked: true,
    });
    for (const changed of [
      { minimumCapacity: 7 },
      { minimumRegistrationCount: round.minimumRegistrationCount + 1 },
      { requiredFacilities: { hasInternet: true as const, hasAirConditioning: true as const } },
    ]) {
      await expect(
        service.updateRound(fixture.managerScope, round.publicId, changed),
      ).rejects.toMatchObject({
        response: { code: 'EVENT_HOSTING_ROUND_MATERIAL_CHANGE_REQUIRES_CANCEL_REOPEN' },
      });
    }
    await expect(
      service.updateOffer(fixture.businessScope, round.publicId, offered.publicId, {
        participantBenefit: 'Onay beklerken değiştirilmiş teklif.',
      }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_CHANGES_REQUESTED' } });
    const closesAt = new Date(Date.now() + 7_200_000).toISOString();
    expect(
      await service.updateRound(fixture.managerScope, round.publicId, { closesAt }),
    ).toMatchObject({
      status: 'draft',
      approvalStatus: 'changes_requested',
      closesAt,
      requirementsLocked: true,
    });
    await service.resubmitRound(fixture.managerScope, round.publicId);
    await expect(service.openRound(fixture.managerScope, round.publicId, {})).rejects.toMatchObject(
      {
        response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' },
      },
    );
    await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' });
    await service.openRound(fixture.managerScope, round.publicId, {});
    const detail = await service.getManagedRound(fixture.managerScope, round.publicId);
    expect(detail).toMatchObject({
      status: 'open',
      approvalStatus: 'approved',
      requirementsLocked: true,
    });
    expect('offers' in detail ? detail.offers : undefined).toEqual([offered]);
    const [history] = await database.sql<{ count: number }[]>`select count(*)::int as count
      from auction_status_history h join event_auctions a on a.id = h.auction_id
      where a.public_id = ${round.publicId} and h.from_status = 'open' and h.to_status = 'draft'`;
    expect(history?.count).toBe(1);
  });

  it.each(['closed', 'payment_defaulted'] as const)(
    'corrects and reapproves a %s process without reopening submissions or replacing the existing offer',
    async (status) => {
      const fixture = await groupEventFixture(`Closed correction ${status}`);
      const round = await service.createRound(fixture.managerScope, {
        eventPublicId: fixture.event.publicId,
        mode: 'hosting_offers',
        opensAt: new Date(Date.now() - 60_000).toISOString(),
        closesAt: new Date(Date.now() + 3_600_000).toISOString(),
        minimumCapacity: 6,
        requiredFacilities: { hasInternet: true },
      });
      await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' });
      await service.openRound(fixture.managerScope, round.publicId, {});
      const offered = await service.submitOffer(fixture.businessScope, round.publicId, {
        businessProfilePublicId: fixture.profile.publicId,
        participantBenefit: 'Her katılımcıya çay ikramı.',
        reservedCapacity: 6,
        relevantOfferTerms: { seating: 'quiet room' },
      });
      await service.closeRound(fixture.managerScope, round.publicId, 'Teklifleri değerlendirme');
      // Represents a historical process that has not yet received separate review.
      await database.sql`update event_auctions set approval_status = 'pending_approval',
        status = ${status} where public_id = ${round.publicId}`;
      await service.reviewRound(fixture.adminScope, round.publicId, {
        decision: 'request-changes',
        reason: 'Mekân gereksinimlerini gözden geçirin.',
      });
      await expect(
        service.selectHost(fixture.managerScope, round.publicId, offered.publicId, 'Uygun mekân'),
      ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' } });
      await expect(
        service.updateRound(fixture.managerScope, round.publicId, {
          closesAt: new Date(Date.now() + 7_200_000).toISOString(),
        }),
      ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_CLOSED_WINDOW_LOCKED' } });
      await expect(
        service.updateRound(fixture.managerScope, round.publicId, {
          requiredFacilities: { hasInternet: true, hasAirConditioning: true },
        }),
      ).rejects.toMatchObject({
        response: { code: 'EVENT_HOSTING_ROUND_MATERIAL_CHANGE_REQUIRES_CANCEL_REOPEN' },
      });
      const corrected = await service.updateRound(fixture.managerScope, round.publicId, {
        minimumCapacity: 6,
        requiredFacilities: { hasInternet: true },
        opensAt: round.opensAt,
        closesAt: round.closesAt,
      });
      expect(corrected).toMatchObject({
        status,
        approvalStatus: 'changes_requested',
        requiredFacilities: { hasInternet: true },
        opensAt: round.opensAt,
        closesAt: round.closesAt,
      });
      expect(await service.resubmitRound(fixture.managerScope, round.publicId)).toMatchObject({
        status,
        approvalStatus: 'pending_approval',
      });
      expect(
        await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' }),
      ).toMatchObject({ status, approvalStatus: 'approved' });
      await expect(
        service.openRound(fixture.managerScope, round.publicId, {}),
      ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_ROUND_NOT_DRAFT' } });
      await expect(
        service.updateOffer(fixture.businessScope, round.publicId, offered.publicId, {
          participantBenefit: 'Kapalı süreçte değiştirilmiş teklif.',
        }),
      ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_ROUND_NOT_OPEN' } });
      const detail = await service.getManagedRound(fixture.managerScope, round.publicId);
      expect('offers' in detail ? detail.offers : undefined).toEqual([offered]);
      const assignment = await service.selectHost(
        fixture.managerScope,
        round.publicId,
        offered.publicId,
        'İşletmenin mevcut teklifi uygundur.',
      );
      expect(assignment).toMatchObject({
        participantBenefit: offered.participantBenefit,
        reservedCapacity: offered.reservedCapacity,
        paymentState: 'not_required',
      });
      const [financial] = await database.sql<{ payments: number; movements: number }[]>`
        select (select count(*)::int from auction_payment_obligations where auction_id = a.id) as payments,
          (select count(*)::int from participation_movements where auction_id = a.id) as movements
        from event_auctions a where a.public_id = ${round.publicId}
      `;
      expect(financial).toEqual({ payments: 0, movements: 0 });
    },
  );

  it('requires separate review, notifies the organizer and keeps corrections pending until resubmitted', async () => {
    const fixture = await groupEventFixture('Review corrections');
    const round = await service.createRound(fixture.managerScope, {
      eventPublicId: fixture.event.publicId,
      mode: 'hosting_offers',
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
      minimumCapacity: 6,
    });
    expect(round).toMatchObject({ status: 'draft', approvalStatus: 'pending_approval' });
    await expect(service.openRound(fixture.managerScope, round.publicId, {})).rejects.toMatchObject(
      { response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' } },
    );
    await expect(
      service.reviewRound(fixture.managerScope, round.publicId, { decision: 'approve' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.reviewRound(fixture.adminScope, round.publicId, {
        decision: 'request-changes',
        reason: '  ',
      }),
    ).rejects.toMatchObject({ response: { code: 'REASON_REQUIRED' } });
    await database.sql`insert into notification_preferences (user_id, auction_result)
      values (${fixture.managerScope.userId}, false)
      on conflict (user_id) do update set auction_result = false`;
    const reason = 'Teklif için gereken kapasiteyi açıklayın.';
    const corrected = await service.reviewRound(fixture.adminScope, round.publicId, {
      decision: 'request-changes',
      reason: `  ${reason}  `,
    });
    expect(corrected).toMatchObject({
      status: 'draft',
      approvalStatus: 'changes_requested',
      approvalReason: reason,
    });
    const notices = await database.sql<
      { recipient_user_id: string; metadata_json: Record<string, unknown> }[]
    >`
      select recipient_user_id, metadata_json from notifications where entity_public_id = ${round.publicId}
        and metadata_json->>'reviewDecision' = 'changes_requested'
    `;
    expect(notices).toEqual([
      expect.objectContaining({
        recipient_user_id: fixture.managerScope.userId,
        metadata_json: expect.objectContaining({
          reason,
          targetPath: `/etkinlikler/${fixture.event.slug}/yonet`,
        }),
      }),
    ]);
    const edited = await service.updateRound(fixture.managerScope, round.publicId, {
      minimumCapacity: 7,
    });
    expect(edited).toMatchObject({
      approvalStatus: 'changes_requested',
      approvalReason: reason,
      minimumCapacity: 7,
    });
    await expect(service.openRound(fixture.managerScope, round.publicId, {})).rejects.toMatchObject(
      { response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' } },
    );
    const resubmitted = await service.resubmitRound(fixture.managerScope, round.publicId);
    expect(resubmitted).toMatchObject({
      status: 'draft',
      approvalStatus: 'pending_approval',
      approvalReason: null,
    });
    await service.reviewRound(fixture.adminScope, round.publicId, {
      decision: 'reject',
      reason: 'Gereken kapasite uygun değil.',
    });
    expect(await service.resubmitRound(fixture.managerScope, round.publicId)).toMatchObject({
      approvalStatus: 'pending_approval',
    });
    await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' });
    expect(
      await service.updateRound(fixture.managerScope, round.publicId, { minimumCapacity: 8 }),
    ).toMatchObject({ approvalStatus: 'pending_approval', approvalReason: null, reviewedAt: null });
    await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' });
    expect(await service.openRound(fixture.managerScope, round.publicId, {})).toMatchObject({
      status: 'open',
      approvalStatus: 'approved',
    });
  });

  it('rolls a process review and its notification back together, then accepts one concurrent decision', async () => {
    const fixture = await groupEventFixture('Review atomicity');
    const round = await service.createRound(fixture.managerScope, {
      eventPublicId: fixture.event.publicId,
      mode: 'hosting_offers',
      minimumCapacity: 6,
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const persist = notifications.createDecisionInTransaction.bind(notifications);
    const announce = vi.spyOn(notifications, 'announceCommitted');
    const failure = vi
      .spyOn(notifications, 'createDecisionInTransaction')
      .mockImplementationOnce(async (sql, params) => {
        await persist(sql, params);
        throw new Error('TEST_HOSTING_NOTIFICATION_FAILURE');
      });
    try {
      await expect(
        service.reviewRound(fixture.adminScope, round.publicId, {
          decision: 'reject',
          reason: 'Eksik koşullar.',
        }),
      ).rejects.toThrow('TEST_HOSTING_NOTIFICATION_FAILURE');
      const [state] = await database.sql<
        {
          approval_status: string;
          approval_reason: string | null;
          notices: number;
          audits: number;
        }[]
      >`
        select a.approval_status, a.approval_reason,
          (select count(*)::int from notifications n where n.entity_public_id = a.public_id) as notices,
          (select count(*)::int from admin_audit_events h where h.target_public_id = a.public_id::text and h.action = 'hosting.round.rejected') as audits
        from event_auctions a where a.public_id = ${round.publicId}
      `;
      expect(state).toEqual({
        approval_status: 'pending_approval',
        approval_reason: null,
        notices: 0,
        audits: 0,
      });
      expect(announce).not.toHaveBeenCalled();
    } finally {
      failure.mockRestore();
      announce.mockRestore();
    }
    const decisions = await Promise.allSettled([
      service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' }),
      service.reviewRound(fixture.adminScope, round.publicId, {
        decision: 'reject',
        reason: 'Başka karar.',
      }),
    ]);
    expect(decisions.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(decisions.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const [count] = await database.sql<{ count: number }[]>`
      select count(*)::int as count from notifications where entity_public_id = ${round.publicId}
    `;
    expect(count?.count).toBe(1);
  });

  it('allows organizer date and capacity edits before any business commitment', async () => {
    const { event, managerScope } = await groupEventFixture('Editable before offers');
    await expect(
      eventsRepository.updateEvent(
        event.slug,
        {
          startsAt: new Date('2036-09-20T12:30:00.000Z'),
          capacity: 5,
        },
        managerScope,
        new Date(),
      ),
    ).resolves.toBeTruthy();
    const stored = await eventsRepository.findBySlugForViewer(managerScope, event.slug, true);
    expect(new Date(stored!.startsAt).toISOString()).toBe('2036-09-20T12:30:00.000Z');
    expect(stored?.capacity).toBe(5);
  });

  it('rejects an organizer edit that waits behind a newly committed business offer', async () => {
    const fixture = await groupEventFixture('Concurrent offer');
    const round = await service.createRound(fixture.managerScope, {
      eventPublicId: fixture.event.publicId,
      mode: 'hosting_offers',
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
      minimumCapacity: 6,
    });
    await service.reviewRound(fixture.adminScope, round.publicId, { decision: 'approve' });
    await service.openRound(fixture.managerScope, round.publicId, {});
    await expectEditBlockedByUncommittedWrite({
      event: fixture.event,
      scope: fixture.managerScope,
      write: (hosting) =>
        hosting.submitOffer(fixture.businessScope, round.publicId, {
          businessProfilePublicId: fixture.profile.publicId,
          participantBenefit: 'Complimentary tea for every participant.',
          reservedCapacity: 6,
        }),
    });
    await expect(
      eventsRepository.updateEvent(
        fixture.event.slug,
        {
          agendaText: 'Introductions followed by a discussion.',
        },
        fixture.managerScope,
        new Date(),
      ),
    ).resolves.toBeTruthy();
  });

  it('rejects an organizer edit that waits behind a newly committed direct host assignment', async () => {
    const fixture = await groupEventFixture('Concurrent direct host');
    await database.sql`update events set hosting_mode = 'direct_venue' where id = ${fixture.event.id}`;
    await expectEditBlockedByUncommittedWrite({
      event: fixture.event,
      scope: fixture.managerScope,
      write: (hosting) =>
        hosting.assignDirectHost(
          fixture.managerScope,
          fixture.event.publicId,
          fixture.profile.publicId,
          'The venue agreed to host this event.',
        ),
    });
  });

  it('implements the free offer lifecycle, scoped selection and immutable award snapshot', async () => {
    const { location, adminScope } = await baseFixtures();
    const managerUserId = await createUser('group-manager');
    const memberUserId = await createUser('group-member');
    const participantUserId = await createUser('event-participant');
    const businessOwnerA = await createUser('business-owner-a');
    const businessOwnerB = await createUser('business-owner-b');
    const managerScope = memberScope(managerUserId, location);
    const unauthorizedScope = memberScope(memberUserId, location);
    const businessScopeA = memberScope(businessOwnerA, location);
    const businessScopeB = memberScope(businessOwnerB, location);

    const [group] = await database.sql<{ id: string }[]>`
      insert into groups (
        slug, name, description, category_id, creator_user_id, province_id,
        district_id, scope, status, member_count, approved_at
      ) values (
        ${`free-host-group-${crypto.randomUUID()}`}, 'Free hosting group',
        'Group fixture for free hosting offers.', ${location.groupCategoryId},
        ${managerUserId}, ${location.provinceId}, ${location.districtId},
        'district', 'active', 2, now()
      ) returning id
    `;
    if (!group) throw new Error('FREE_HOSTING_TEST_GROUP_CREATE_FAILED');
    await database.sql`
      insert into group_memberships (group_id, user_id, role, status)
      values (${group.id}, ${managerUserId}, 'admin', 'active'),
        (${group.id}, ${memberUserId}, 'member', 'active')
    `;

    const profileA = await createBusiness(businessOwnerA, location, 'A', 12, true);
    const profileB = await createBusiness(businessOwnerB, location, 'B', 4, false);
    const startsAt = '2036-08-18T12:00:00.000Z';
    const endsAt = '2036-08-18T14:30:00.000Z';
    const groupEvent = await createEvent({
      location,
      organizerType: 'group',
      organizerId: group.id,
      startsAt,
      endsAt,
      title: 'Six-person community meetup',
    });
    const systemEvent = await createEvent({
      location,
      organizerType: 'platform_admin',
      organizerId: adminScope.userId,
      startsAt,
      endsAt,
      title: 'Overlapping system meetup',
    });
    await database.sql`
      insert into event_participations (event_id, user_id, status)
      values (${groupEvent.id}, ${memberUserId}, 'confirmed'),
        (${groupEvent.id}, ${participantUserId}, 'confirmed')
    `;

    const opensAt = new Date(Date.now() - 60_000).toISOString();
    const closesAt = new Date(Date.now() + 3_600_000).toISOString();
    const groupRound = await service.createRound(managerScope, {
      eventPublicId: groupEvent.publicId,
      mode: 'hosting_offers',
      opensAt,
      closesAt,
      minimumCapacity: 6,
      requiredFacilities: { hasInternet: true },
    });
    await expect(service.openRound(managerScope, groupRound.publicId, {})).rejects.toMatchObject({
      response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' },
    });
    await service.reviewRound(adminScope, groupRound.publicId, { decision: 'approve' });
    await service.openRound(managerScope, groupRound.publicId, {});
    const systemRound = await service.createRound(adminScope, {
      eventPublicId: systemEvent.publicId,
      mode: 'hosting_offers',
      opensAt,
      closesAt,
      minimumCapacity: 6,
      requiredFacilities: { hasInternet: true },
    });
    await service.reviewRound(adminScope, systemRound.publicId, { decision: 'approve' });
    await service.openRound(adminScope, systemRound.publicId, {});

    const visibleRound = await service.getRound(businessScopeA, groupRound.publicId, false);
    expect(visibleRound).toMatchObject({
      event: {
        title: 'Six-person community meetup',
        expectedDurationMinutes: 150,
        registeredParticipantCount: 2,
        capacityRequirement: 6,
        requiredFacilities: { hasInternet: true },
      },
    });
    expect(JSON.stringify(visibleRound)).not.toContain('PRIVATE_');

    await expect(
      service.submitOffer(businessScopeA, groupRound.publicId, {
        businessProfilePublicId: profileA.publicId,
        financialBidAmountKurus: '0',
        participantBenefit: 'Financial data must be rejected.',
        reservedCapacity: 6,
      }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN' } });

    const offerA = await service.submitOffer(businessScopeA, groupRound.publicId, {
      businessProfilePublicId: profileA.publicId,
      participantBenefit: 'First teas are complimentary.',
      reservedCapacity: 6,
      message: 'A quiet section will be reserved.',
      relevantOfferTerms: { section: 'quiet' },
    });
    expect(offerA).toMatchObject({
      availableFacilities: { hasInternet: true, hasAirConditioning: true },
      venueIdentity: { businessProfilePublicId: profileA.publicId, displayName: 'Venue A' },
    });
    expect(offerA).not.toHaveProperty('financialBidAmountKurus');

    await expect(
      service.submitOffer(businessScopeA, groupRound.publicId, {
        businessProfilePublicId: profileA.publicId,
        participantBenefit: 'Duplicate offer.',
        reservedCapacity: 6,
      }),
    ).rejects.toMatchObject({ status: 409 });

    const updatedOfferA = await service.updateOffer(
      businessScopeA,
      groupRound.publicId,
      offerA.publicId,
      {
        participantBenefit: 'Fifteen percent participant discount.',
        message: 'Updated while the round is open.',
      },
    );
    expect(updatedOfferA.participantBenefit).toBe('Fifteen percent participant discount.');

    await expect(
      service.submitOffer(businessScopeB, groupRound.publicId, {
        businessProfilePublicId: profileB.publicId,
        participantBenefit: 'Ineligible offer.',
        reservedCapacity: 6,
      }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE' } });
    await database.sql`
      update organization_profiles
      set max_capacity = 8, has_internet = true, facilities_updated_at = now()
      where id = ${profileB.id}
    `;
    const offerB = await service.submitOffer(businessScopeB, groupRound.publicId, {
      businessProfilePublicId: profileB.publicId,
      participantBenefit: 'Reserved table for six.',
      reservedCapacity: 6,
    });
    const withdrawn = await service.withdrawOffer(
      businessScopeB,
      groupRound.publicId,
      offerB.publicId,
    );
    expect(withdrawn.status).toBe('withdrawn');

    const overlappingOffer = await service.submitOffer(businessScopeA, systemRound.publicId, {
      businessProfilePublicId: profileA.publicId,
      participantBenefit: 'Offer submitted before another award creates a conflict.',
      reservedCapacity: 6,
    });

    await service.closeRound(managerScope, groupRound.publicId, 'Select a free venue.');
    await expect(
      service.updateOffer(businessScopeA, groupRound.publicId, offerA.publicId, {
        participantBenefit: 'Stale frontend update.',
      }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_ROUND_NOT_OPEN' } });
    await expect(
      service.selectHost(
        unauthorizedScope,
        groupRound.publicId,
        offerA.publicId,
        'Unauthorized member selection.',
      ),
    ).rejects.toMatchObject({
      response: { code: 'EVENT_HOSTING_WINNER_SELECTION_FORBIDDEN' },
    });

    const assignment = await service.selectHost(
      managerScope,
      groupRound.publicId,
      offerA.publicId,
      'Group manager selected the complete free offer.',
    );
    expect(assignment).toMatchObject({
      sourceOfferPublicId: offerA.publicId,
      participantBenefit: 'Fifteen percent participant discount.',
      reservedCapacity: 6,
      paymentState: 'not_required',
    });
    expect(assignment.officialVenue).toMatchObject({
      venueName: 'Venue A',
      facilities: { hasInternet: true, hasAirConditioning: true },
    });
    const participantFacingEvent = await eventsRepository.findBySlugForViewer(
      managerScope,
      groupEvent.slug,
      true,
    );
    expect(participantFacingEvent).toMatchObject({
      officialHostDisplayName: 'Venue A',
      officialHostVenueName: 'Venue A',
      officialHostAddressText: 'Public address A',
      officialHostParticipantBenefit: 'Fifteen percent participant discount.',
      officialHostFacilities: { hasInternet: true, hasAirConditioning: true },
    });

    const [participantNotification] = await database.sql<{ metadata: Record<string, unknown> }[]>`
      select metadata_json as metadata
      from notifications
      where recipient_user_id = ${participantUserId}
        and entity_public_id = ${groupEvent.publicId}
        and metadata_json->>'action' = 'hosting.official_host.assigned'
      limit 1
    `;
    expect(participantNotification?.metadata).toMatchObject({
      event: {
        publicId: groupEvent.publicId,
        title: 'Six-person community meetup',
        startsAt,
      },
      business: { name: 'Venue A' },
      venue: { name: 'Venue A', addressText: 'Public address A' },
      participantBenefit: 'Fifteen percent participant discount.',
    });

    const participations = await database.sql<{ id: string; user_id: string }[]>`
      select id, user_id from event_participations
      where event_id = ${groupEvent.id} and user_id in (${memberUserId}, ${participantUserId})
      order by user_id
    `;
    const firstParticipation = participations[0];
    const secondParticipation = participations[1];
    if (!firstParticipation || !secondParticipation) {
      throw new Error('FREE_HOSTING_TEST_PARTICIPATIONS_MISSING');
    }
    await database.sql`
      insert into event_check_ins (
        event_id, official_host_assignment_id, participation_id, checked_in_by_user_id,
        attendance_level, verification_source, self_present_at, verified_at
      )
      select ${groupEvent.id}, eha.id, ${firstParticipation.id}, ${firstParticipation.user_id},
        'self_present', 'none', now(), null
      from event_host_assignments eha where eha.public_id = ${assignment.publicId}
    `;
    await database.sql`
      insert into event_check_ins (
        event_id, official_host_assignment_id, participation_id, checked_in_by_user_id,
        attendance_level, verification_source, self_present_at, verified_at, verified_by_user_id
      )
      select ${groupEvent.id}, eha.id, ${secondParticipation.id}, ${managerUserId},
        'verified', 'organizer', now(), now(), ${managerUserId}
      from event_host_assignments eha where eha.public_id = ${assignment.publicId}
    `;
    await database.sql`
      insert into organization_follows (organization_profile_id, user_id, created_at)
      values (${profileA.id}, ${participantUserId}, '2037-01-01T00:00:00.000Z')
    `;
    const aggregate = await service.participantAggregate(businessScopeA, assignment.publicId);
    expect(aggregate).toEqual(
      expect.objectContaining({
        assignmentPublicId: assignment.publicId,
        registeredParticipantCount: 2,
        selfPresentCount: 1,
        verifiedAttendanceCount: 1,
        benefitUsedCount: null,
        newFollowersAfterEventCount: 1,
      }),
    );
    expect(JSON.stringify(aggregate)).not.toContain(memberUserId);
    await expect(
      service.participantAggregate(businessScopeB, assignment.publicId),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_OFFER_FORBIDDEN' } });

    const otherEvent = await createEvent({
      location,
      organizerType: 'platform_admin',
      organizerId: adminScope.userId,
      startsAt: '2036-08-19T12:00:00.000Z',
      endsAt: '2036-08-19T14:30:00.000Z',
      title: 'Separate official venue context',
    });
    await database.sql`
      update events set hosting_mode = 'direct_venue', venue_name = 'Venue B'
      where id = ${otherEvent.id}
    `;
    const otherAssignment = await service.assignDirectHost(
      adminScope,
      otherEvent.publicId,
      profileB.publicId,
      'Create a distinct official host context.',
    );
    await expect(
      database.sql`
        insert into event_check_in_sessions (
          event_id, official_host_assignment_id, opened_by_user_id, opened_at, closes_at
        )
        select ${groupEvent.id}, eha.id, ${managerUserId}, now(), now() + interval '1 hour'
        from event_host_assignments eha where eha.public_id = ${otherAssignment.publicId}
      `,
    ).rejects.toMatchObject({ code: '23514' });

    const [boundSession] = await database.sql<{ publicId: string }[]>`
      insert into event_check_in_sessions (
        event_id, official_host_assignment_id, opened_by_user_id, opened_at, closes_at
      )
      select ${groupEvent.id}, eha.id, ${managerUserId}, now(), now() + interval '1 hour'
      from event_host_assignments eha where eha.public_id = ${assignment.publicId}
      returning public_id as "publicId"
    `;
    const [boundContext] = await database.sql<{ assignmentPublicId: string | null }[]>`
      select eha.public_id as "assignmentPublicId"
      from event_check_in_sessions ecs
      left join event_host_assignments eha on eha.id = ecs.official_host_assignment_id
      where ecs.public_id = ${boundSession?.publicId ?? null}
    `;
    expect(boundContext?.assignmentPublicId).toBe(assignment.publicId);
    expect(assignment.financialBidAmountKurus).toBeNull();

    await expect(
      database.sql`
        update auction_bids
        set participant_benefit = 'Bypassed closed-round mutation'
        where public_id = ${offerA.publicId}
      `,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      database.sql`
        insert into auction_payment_obligations (
          auction_id, bid_id, organization_profile_id, amount_due_kurus, due_at
        )
        select b.auction_id, b.id, b.organization_profile_id, 1, now() + interval '1 hour'
        from auction_bids b
        where b.public_id = ${offerA.publicId}
      `,
    ).rejects.toMatchObject({ code: '23514' });

    await expect(
      database.sql`
        update event_host_assignments
        set participant_benefit_snapshot = 'Mutated winning terms'
        where public_id = ${assignment.publicId}
      `,
    ).rejects.toMatchObject({ code: '23514' });

    await service.closeRound(adminScope, systemRound.publicId, 'Admin selection window.');
    await expect(
      service.selectHost(
        unauthorizedScope,
        systemRound.publicId,
        overlappingOffer.publicId,
        'Non-admin system event selection.',
      ),
    ).rejects.toMatchObject({
      response: { code: 'EVENT_HOSTING_WINNER_SELECTION_FORBIDDEN' },
    });
    await expect(
      service.selectHost(
        adminScope,
        systemRound.publicId,
        overlappingOffer.publicId,
        'Admin rechecks overlap at award.',
      ),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE' } });

    const changedStart = '2036-08-18T12:15:00.000Z';
    await expect(
      eventsRepository.updateEvent(
        groupEvent.slug,
        { startsAt: new Date(changedStart) },
        managerScope,
        new Date(),
      ),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_EDIT_LOCKED' } });
    await eventsRepository.updateEvent(
      groupEvent.slug,
      { startsAt: new Date(changedStart) },
      adminScope,
      new Date(),
      true,
    );
    const [materialNotification] = await database.sql<{ metadata: Record<string, unknown> }[]>`
      select metadata_json as metadata
      from notifications
      where recipient_user_id = ${participantUserId}
        and entity_public_id = ${groupEvent.publicId}
        and metadata_json->>'action' = 'hosting.official_host.material_change'
      order by created_at desc
      limit 1
    `;
    expect(materialNotification?.metadata).toMatchObject({
      event: { publicId: groupEvent.publicId, startsAt: changedStart },
      business: { name: 'Venue A' },
      venue: { name: 'Venue A' },
    });

    const [sideEffects] = await database.sql<
      { paymentObligations: number; participantNotifications: number }[]
    >`
      select
        (select count(*)::int from auction_payment_obligations apo
          join event_auctions ea on ea.id = apo.auction_id
          where ea.public_id in (${groupRound.publicId}, ${systemRound.publicId}))
          as "paymentObligations",
        (select count(*)::int from notifications n
          where n.entity_type = 'event'
            and n.entity_public_id in (${groupEvent.publicId}, ${systemEvent.publicId}))
          as "participantNotifications"
    `;
    expect(sideEffects).toEqual({ paymentObligations: 0, participantNotifications: 6 });
  });
});
