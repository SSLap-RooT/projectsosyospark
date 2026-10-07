import { NotificationsService } from '../notifications/notifications.service.js';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient, seedTurkiyeLocations } from '@sosyospark/database';
import { directPurchaseFixture } from '../finance/test-direct-purchase.js';
import { FinancialLedgerService } from '../finance/finance.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventsRepository } from '../events/events.repository.js';
import { EventHostingService } from './event-hosting.service.js';

const env = loadDatabaseEnv(process.env);
const database = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 2 });
const ledger = new FinancialLedgerService(database);
const notifications = new NotificationsService(database, {
  emit() {},
} as unknown as ConstructorParameters<typeof NotificationsService>[1]);
const service = new EventHostingService(database, ledger, notifications);
const events = new EventsRepository(database, notifications);
const purchases = directPurchaseFixture(database);
beforeAll(async () => purchases.setup());

type BaseFixture = {
  provinceId: string;
  districtId: string;
  provinceSlug: string;
  districtSlug: string;
  categoryId: string;
};

function scope(userId: string, fixture: BaseFixture): ViewerScope {
  const changedAt = new Date();
  return {
    userId,
    provinceId: fixture.provinceId,
    districtId: fixture.districtId,
    provinceSlug: fixture.provinceSlug,
    districtSlug: fixture.districtSlug,
    locationChangedAt: changedAt,
    nextLocationChangeAt: new Date(changedAt.getTime() + 30 * 86_400_000),
    platformRole: 'standard_user',
    adminProvinceId: null,
    adminDistrictId: null,
  };
}

async function fixtures() {
  await seedTurkiyeLocations(database);
  const [base] = await database.sql<BaseFixture[]>`
    select p.id as "provinceId", d.id as "districtId", p.slug as "provinceSlug",
      d.slug as "districtSlug", ec.id as "categoryId"
    from provinces p
    join lateral (select id, slug from districts where province_id = p.id order by id limit 1) d on true
    join lateral (select id from event_categories where active = true order by position, id limit 1) ec on true
    order by p.id limit 1
  `;
  if (!base) throw new Error('SEALED_HOSTING_TEST_REQUIRES_LOCATION');
  const admin = { userId: await createUser('sealed-admin') };
  await database.sql`
    insert into platform_role_assignments (user_id, role, active)
    values (${admin.userId}, 'super_admin', true)
  `;
  return {
    base,
    adminScope: { ...scope(admin.userId, base), platformRole: 'super_admin' as const },
  };
}

async function createUser(label: string) {
  const email = `${label}-${crypto.randomUUID()}@example.test`;
  const [user] = await database.sql<{ id: string }[]>`
    insert into users (email, normalized_email, status)
    values (${email}, ${email}, 'active') returning id
  `;
  if (!user) throw new Error('SEALED_HOSTING_TEST_USER_CREATE_FAILED');
  return user.id;
}

async function createBusiness(ownerId: string, base: BaseFixture, label: string) {
  const [organization] = await database.sql<{ id: string }[]>`
    insert into organizations (type, legal_name, status, owner_user_id, approved_at)
    values ('business', ${`Sealed ${label}`}, 'active', ${ownerId}, now()) returning id
  `;
  if (!organization) throw new Error('SEALED_HOSTING_TEST_ORGANIZATION_CREATE_FAILED');
  const [profile] = await database.sql<{ id: string; publicId: string }[]>`
    insert into organization_profiles (
      organization_id, slug, display_name, description, province_id, district_id,
      address_text, status, approved_at, verified, max_capacity, has_internet,
      has_air_conditioning, facilities_updated_at
    ) values (
      ${organization.id}, ${`sealed-${label}-${crypto.randomUUID()}`.toLowerCase()},
      ${`Sealed Venue ${label}`}, 'Verified sealed-bid venue.', ${base.provinceId},
      ${base.districtId}, ${`Address ${label}`}, 'active', now(), true, 80, true, true, now()
    ) returning id, public_id as "publicId"
  `;
  if (!profile) throw new Error('SEALED_HOSTING_TEST_PROFILE_CREATE_FAILED');
  await database.sql`
    insert into organization_memberships (organization_id, user_id, role, status, approved_at)
    values (${organization.id}, ${ownerId}, 'owner', 'active', now())
  `;
  return profile;
}

async function createEvent(
  adminId: string,
  base: BaseFixture,
  mode: 'direct_venue' | 'sealed_hosting_bid',
  startsAt: string,
  endsAt: string,
) {
  const [event] = await database.sql<{ id: string; publicId: string }[]>`
    insert into events (
      slug, title, description, category_id, organizer_type, organizer_user_id,
      province_id, district_id, scope, status, hosting_mode, is_free, capacity,
      starts_at, ends_at, registration_deadline, venue_name
    ) values (
      ${`sealed-host-event-${crypto.randomUUID()}`}, 'Sealed hosting event',
      'A real sealed hosting comparison fixture.', ${base.categoryId}, 'platform_admin',
      ${adminId}, ${base.provinceId}, ${base.districtId}, 'district', 'published', ${mode},
      true, 30, ${startsAt}, ${endsAt},
      ${new Date(new Date(startsAt).getTime() - 86_400_000).toISOString()},
      ${mode === 'direct_venue' ? 'Direct venue' : null}
    ) returning id, public_id as "publicId"
  `;
  if (!event) throw new Error('SEALED_HOSTING_TEST_EVENT_CREATE_FAILED');
  return event;
}

afterAll(async () => {
  await purchases.restore();
  await database.close();
});

async function creditRound(adminScope: ViewerScope, base: BaseFixture, label: string) {
  const startsAt = new Date(Date.now() + 365 * 86400000).toISOString();
  const endsAt = new Date(new Date(startsAt).getTime() + 3600000).toISOString();
  const event = await createEvent(adminScope.userId, base, 'sealed_hosting_bid', startsAt, endsAt);
  for (let i = 0; i < 25; i++) {
    const userId = await createUser(`${label}-attendee`);
    await database.sql`insert into event_participations(event_id, user_id, status) values (${event.id}, ${userId}, 'confirmed')`;
  }
  const round = await service.createRound(adminScope, {
    eventPublicId: event.publicId,
    mode: 'sealed_hosting_bid',
    opensAt: new Date(Date.now() - 60000).toISOString(),
    closesAt: new Date(Date.now() + 3600000).toISOString(),
    minimumCapacity: 30,
    requiredParticipationCredits: 3,
    requiredFacilities: { hasInternet: true, hasAirConditioning: true },
  });
  await expect(service.openRound(adminScope, round.publicId, {})).rejects.toMatchObject({
    response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' },
  });
  await service.reviewRound(adminScope, round.publicId, { decision: 'approve' });
  await service.openRound(adminScope, round.publicId, {});
  return { event, round, startsAt, endsAt };
}

const terms = {
  committedCapacity: 40,
  participantBenefit: 'One complimentary beverage per participant.',
  facilityCommitments: ['Dedicated room', 'Wi-Fi and air conditioning'],
};

describe('sealed credit hosting bids', () => {
  it('keeps bids sealed and finalizes an immutable credit-funded winner without a monetary obligation', async () => {
    const { base, adminScope } = await fixtures();
    const ownerA = await createUser('credit-owner-a');
    const ownerB = await createUser('credit-owner-b');
    const outsider = scope(await createUser('outsider'), base);
    const profileA = await createBusiness(ownerA, base, 'A');
    const profileB = await createBusiness(ownerB, base, 'B');
    const scopeA = scope(ownerA, base),
      scopeB = scope(ownerB, base);
    await purchases.credits(ownerA, profileA.publicId, 5);
    await purchases.credits(ownerB, profileB.publicId, 5);
    const { event, round, startsAt, endsAt } = await creditRound(adminScope, base, 'sealed');
    await expect(
      service.submitBid(scopeA, round.publicId, {
        ...terms,
        businessProfilePublicId: profileA.publicId,
        hostingFeeOfferKurus: '10000',
      }),
    ).rejects.toMatchObject({ response: { code: 'PARTICIPATION_MONEY_BID_FORBIDDEN' } });
    const bidA = await service.submitBid(scopeA, round.publicId, {
      ...terms,
      businessProfilePublicId: profileA.publicId,
    });
    const bidB = await service.submitBid(scopeB, round.publicId, {
      ...terms,
      businessProfilePublicId: profileB.publicId,
      participantBenefit: 'Ten percent menu discount.',
    });
    expect(
      (
        await service.submitBid(scopeA, round.publicId, {
          ...terms,
          businessProfilePublicId: profileA.publicId,
        })
      ).publicId,
    ).toBe(bidA.publicId);
    expect((await purchases.service.account(ownerA, profileA.publicId)).account).toMatchObject({
      availableCredits: 2,
      reservedCredits: 3,
    });
    const ownerView = await service.getRound(scopeA, round.publicId, false);
    expect(ownerView).toMatchObject({ myBid: { hostingFeeOfferKurus: null } });
    expect(JSON.stringify(ownerView)).not.toContain('Ten percent menu discount.');
    expect(ownerView).not.toHaveProperty('bidCount');
    expect(ownerView).not.toHaveProperty('rank');
    await expect(service.getRound(outsider, round.publicId, false)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      service.updateBid(outsider, round.publicId, bidA.publicId, {
        participantBenefit: 'Unauthorized',
      }),
    ).rejects.toMatchObject({ status: 404 });
    // Tur kapanmadan yönetici tur bilgilerini görebilir ama teklifleri göremez;
    // istek reddedilseydi yönetici liste kaydını hiç açamazdı.
    const beforeClose = await service.getRound(adminScope, round.publicId, true);
    expect(beforeClose).toMatchObject({ sealedBidsHidden: true });
    expect(beforeClose).not.toHaveProperty('bids');
    expect(JSON.stringify(beforeClose)).not.toContain('Ten percent menu discount.');
    await service.closeRound(adminScope, round.publicId, 'Compare participant packages');
    await expect(
      service.updateBid(scopeA, round.publicId, bidA.publicId, { participantBenefit: 'Too late' }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_ROUND_NOT_OPEN' } });
    const view = await service.getRound(adminScope, round.publicId, true);
    if (!('bids' in view) || !view.bids) throw new Error('ADMIN_BIDS_MISSING');
    expect(view.bids).toHaveLength(2);
    expect(view.bids).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          publicId: bidA.publicId,
          hostingFeeOfferKurus: null,
          facilityMatch: true,
        }),
        expect.objectContaining({ publicId: bidB.publicId, hostingFeeOfferKurus: null }),
      ]),
    );
    await database.sql`update organization_profiles set max_capacity = 20, facilities_updated_at = now() where id = ${profileA.id}`;
    await expect(
      service.selectHost(adminScope, round.publicId, bidA.publicId, 'Capacity recheck'),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE' } });
    await database.sql`update organization_profiles set max_capacity = 80, facilities_updated_at = now() where id = ${profileA.id}`;
    const conflict = await createEvent(adminScope.userId, base, 'direct_venue', startsAt, endsAt);
    const conflictAssignment = await service.assignDirectHost(
      adminScope,
      conflict.publicId,
      profileA.publicId,
      'Schedule conflict',
    );
    await expect(
      service.selectHost(adminScope, round.publicId, bidA.publicId, 'Schedule recheck'),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE' } });
    await service.cancelAssignment(adminScope, conflictAssignment.publicId, 'Clear conflict');
    const assignment = await service.selectHost(
      adminScope,
      round.publicId,
      bidA.publicId,
      'Stronger participant benefit',
    );
    expect(assignment).toMatchObject({ status: 'active', paymentState: 'not_required' });
    expect(
      (await service.selectHost(adminScope, round.publicId, bidA.publicId, 'Duplicate selection'))
        .publicId,
    ).toBe(assignment.publicId);
    await expect(
      service.selectHost(adminScope, round.publicId, bidB.publicId, 'Cannot replace'),
    ).rejects.toMatchObject({ response: { code: 'AUCTION_WINNER_IMMUTABLE' } });
    expect((await purchases.service.account(ownerA, profileA.publicId)).account).toMatchObject({
      availableCredits: 2,
      reservedCredits: 0,
    });
    expect((await purchases.service.account(ownerB, profileB.publicId)).account).toMatchObject({
      availableCredits: 5,
      reservedCredits: 0,
    });
    expect(
      await database.sql`select id from auction_payment_obligations where auction_id = (select id from event_auctions where public_id = ${round.publicId})`,
    ).toHaveLength(0);
    expect(
      await database.sql`select id from event_host_provisional_winners where event_id = ${event.id}`,
    ).toHaveLength(0);
    await expect(
      database.sql`delete from event_host_assignments where public_id = ${assignment.publicId}`,
    ).rejects.toThrow('EVENT_HOSTING_ASSIGNMENT_DELETE_FORBIDDEN');
    expect(await events.findByPublicIdForAdmin(event.publicId, adminScope.userId)).toMatchObject({
      officialHostAssignmentPublicId: assignment.publicId,
      officialHostBusinessProfilePublicId: profileA.publicId,
    });
  });

  it('keeps consumed winner rights spent and requires fresh participation after withdrawal without monetary penalties', async () => {
    const { base, adminScope } = await fixtures();
    const owner = await createUser('withdrawing-owner'),
      nextOwner = await createUser('next-owner');
    const profile = await createBusiness(owner, base, 'first'),
      next = await createBusiness(nextOwner, base, 'next');
    await purchases.credits(owner, profile.publicId, 5);
    await purchases.credits(nextOwner, next.publicId, 5);
    const { event, round } = await creditRound(adminScope, base, 'withdraw');
    const bid = await service.submitBid(scope(owner, base), round.publicId, {
      ...terms,
      businessProfilePublicId: profile.publicId,
    });
    const nextBid = await service.submitBid(scope(nextOwner, base), round.publicId, {
      ...terms,
      businessProfilePublicId: next.publicId,
    });
    await service.closeRound(adminScope, round.publicId, 'Select host');
    const assignment = await service.selectHost(
      adminScope,
      round.publicId,
      bid.publicId,
      'Select first host',
    );
    await service.withdrawSelectedHost(scope(owner, base), assignment.publicId, 'Cannot host');
    expect((await purchases.service.account(owner, profile.publicId)).account).toMatchObject({
      availableCredits: 2,
      reservedCredits: 0,
    });
    expect((await purchases.service.account(nextOwner, next.publicId)).account).toMatchObject({
      availableCredits: 5,
      reservedCredits: 0,
    });
    await expect(
      service.selectHost(adminScope, round.publicId, nextBid.publicId, 'Old losing bid'),
    ).rejects.toThrow();
    const [state] =
      await database.sql`select status, participation_round from event_auctions where public_id = ${round.publicId}`;
    expect(state).toMatchObject({ status: 'closed', participation_round: 2 });
    const reopening = await service.requestReopenRound(adminScope, round.publicId, {
      closesAt: new Date(Date.now() + 7200000).toISOString(),
      reason: 'Selected host withdrew; request fresh participation.',
    });
    expect(reopening).toMatchObject({ status: 'draft', approvalStatus: 'pending_approval' });
    await expect(service.openRound(adminScope, round.publicId, {})).rejects.toMatchObject({
      response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' },
    });
    expect((await purchases.service.account(owner, profile.publicId)).account).toMatchObject({
      availableCredits: 2,
      reservedCredits: 0,
    });
    await service.reviewRound(adminScope, round.publicId, { decision: 'approve' });
    await service.openRound(adminScope, round.publicId, {});
    const fresh = await service.submitBid(scope(nextOwner, base), round.publicId, {
      ...terms,
      businessProfilePublicId: next.publicId,
    });
    expect((await purchases.service.account(nextOwner, next.publicId)).account).toMatchObject({
      availableCredits: 2,
      reservedCredits: 3,
    });
    await service.closeRound(adminScope, round.publicId, 'Select fresh participant');
    const final = await service.selectHost(
      adminScope,
      round.publicId,
      fresh.publicId,
      'Fresh rights reserved',
    );
    expect(await events.findByPublicIdForAdmin(event.publicId, adminScope.userId)).toMatchObject({
      officialHostAssignmentPublicId: final.publicId,
      officialHostBusinessProfilePublicId: next.publicId,
    });
    expect(
      await service.cancelAssignment(adminScope, final.publicId, 'Cancelled event'),
    ).toMatchObject({ status: 'cancelled', paymentState: 'not_required' });
    expect((await purchases.service.account(nextOwner, next.publicId)).account).toMatchObject({
      availableCredits: 2,
      reservedCredits: 0,
    });
    const [counts] = await database.sql`select
      (select count(*)::int from auction_penalties where auction_id = a.id) as penalties,
      (select count(*)::int from auction_payment_obligations where auction_id = a.id) as payments,
      (select count(*)::int from participation_movements where auction_id = a.id and type = 'CONSUME') as consumed
      from event_auctions a where public_id = ${round.publicId}`;
    expect(counts).toEqual({ penalties: 0, payments: 0, consumed: 2 });
  });
});
