import { registerMember } from '../auth/test-register-member.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { AuctionsService } from './auctions.service.js';
import { directPurchaseFixture } from '../finance/test-direct-purchase.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p12${randomUUID().slice(0, 8)}`;
const OPEN_AT = '2000-01-01T00:00:00.000Z';
const EVENT_START = Date.now() + 86_400_000;
const CLOSE_AT = new Date(EVENT_START - 3_600_000).toISOString();
const BID_TERMS = {
  participantBenefit: 'Complimentary beverage for each participant.',
  facilityCommitments: ['Reserved seating and Wi-Fi'],
};

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };
type OrganizationFixture = { publicId: string; profilePublicId: string };

let userCounter = 0;
let eventCounter = 0;
let orgCounter = 0;

function nextUser(prefix: string) {
  userCounter += 1;
  const id = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  return {
    email: `${id.toLowerCase()}@example.com`,
    password: 'ValidPass12',
    username: id.toLowerCase(),
    firstName: 'Phase',
    lastName: 'Twelve',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function eventBody(overrides: Partial<Record<string, unknown>> = {}) {
  eventCounter += 1;
  return {
    title: `Auction Event ${RUN_ID} ${eventCounter}`,
    description: `Auction Event ${RUN_ID} ${eventCounter} description`,
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 100,
    startsAt: new Date(EVENT_START).toISOString(),
    endsAt: new Date(EVENT_START + 7_200_000).toISOString(),
    registrationDeadline: new Date(EVENT_START).toISOString(),
    venueName: `Venue ${eventCounter}`,
    addressText: `Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

describe('API auctions integration technical acceptance', () => {
  let created: CreatedApi;
  let auctions: AuctionsService;
  let purchases: ReturnType<typeof directPurchaseFixture>;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '3000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '3000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '3000',
    });
    created = await createApiApp(env);
    await created.app.init();
    auctions = created.app.get(AuctionsService);
    purchases = directPurchaseFixture(created.db);
    await purchases.setup();
    await seedTurkiyeLocations(created.db);
    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez')
    `;
    for (const row of rows) {
      antalyaProvinceId = row.province_id;
      if (row.district_slug === 'muratpasa') muratpasaDistrictId = row.district_id;
      if (row.district_slug === 'kepez') kepezDistrictId = row.district_id;
    }
  });

  afterAll(async () => {
    await purchases.restore();
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function makePlatformRole(
    userId: string,
    role: 'super_admin' | 'province_admin' | 'district_admin',
  ) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (
        ${userId},
        ${role},
        ${role === 'super_admin' ? null : antalyaProvinceId},
        ${role === 'district_admin' ? muratpasaDistrictId : null}
      )
    `;
  }

  async function publishedEvent(owner: SignedInUser, admin: SignedInUser) {
    // A group manager may organize events above the four-person member limit.
    const [group] = await created.db.sql<{ id: string; slug: string }[]>`
      insert into groups (slug, name, description, category_id, creator_user_id,
        province_id, district_id, scope, status)
      select ${`auction-group-${randomUUID()}`}, 'Auction organizer group',
        'Group for the auction acceptance fixture.', id, ${owner.userId},
        ${antalyaProvinceId}, ${muratpasaDistrictId}, 'district', 'active'
      from group_categories where active = true order by position, id limit 1
      returning id, slug
    `;
    if (!group) throw new Error('AUCTION_TEST_GROUP_CATEGORY_REQUIRED');
    await created.db.sql`
      insert into group_memberships (group_id, user_id, role, status)
      values (${group.id}, ${owner.userId}, 'owner', 'active')
    `;
    const response = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody({ organizerType: 'group', groupSlug: group.slug }));
    expect(response.status).toBe(201);
    const submit = await owner.agent
      .post(`/api/v1/events/${response.body.event.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submit.status).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/events/${response.body.event.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    return approve.body.event as { publicId: string };
  }

  async function createAuction(admin: SignedInUser, eventPublicId?: string) {
    const event = eventPublicId
      ? { publicId: eventPublicId }
      : await publishedEvent(await signedInAt('eventowner'), admin);
    const response = await admin.agent
      .post('/api/v1/admin/auctions')
      .set('Origin', ORIGIN)
      .send({
        eventPublicId: event.publicId,
        scope: 'district',
        minimumCapacity: 50,
        requiredParticipationCredits: 3,
        opensAt: OPEN_AT,
        closesAt: CLOSE_AT,
        paymentWindowHours: 24,
        requiredAmenitySlugs: ['wifi'],
      });
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    return response.body.auction as { publicId: string; status: string };
  }

  async function activeBusiness(
    owner: SignedInUser,
    params: Partial<{
      type: string;
      districtId: string;
      maxCapacity: number;
      amenity: boolean;
    }> = {},
  ): Promise<OrganizationFixture> {
    orgCounter += 1;
    const response = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: params.type ?? 'business',
        ...((params.type ?? 'business') === 'business'
          ? {
              mapLocation:
                params.districtId === kepezDistrictId
                  ? { latitude: 36.94, longitude: 30.71, confirmed: true }
                  : { latitude: 36.884, longitude: 30.72, confirmed: true },
            }
          : {}),
        legalName: `Auction Org ${RUN_ID} ${orgCounter} Legal`,
        registrationNumber: `AUC-${RUN_ID}-${orgCounter}`,
        taxNumber: `88${orgCounter}99`,
        displayName: `Auction Org ${RUN_ID} ${orgCounter}`,
        description: 'Auction fixture organization',
        provinceId: antalyaProvinceId,
        districtId: params.districtId ?? muratpasaDistrictId,
      });
    expect(response.status).toBe(201);
    const publicId = response.body.organization.publicId as string;
    const profilePublicId = response.body.organization.profiles[0].publicId as string;
    await created.db.sql`update organizations set status = 'active' where public_id = ${publicId}`;
    await created.db.sql`
      update organization_profiles
      set status = 'active', verified = true, max_capacity = ${params.maxCapacity ?? 100},
          address_text = 'Auction test venue', facilities_updated_at = now(), has_internet = true
      where public_id = ${profilePublicId}
    `;
    if (params.amenity ?? true) {
      await created.db.sql`
        insert into organization_profile_amenities (organization_profile_id, amenity_id)
        select op.id, oa.id
        from organization_profiles op
        join organization_amenities oa on oa.slug = 'wifi'
        where op.public_id = ${profilePublicId}
        on conflict do nothing
      `;
    }
    await purchases.credits(owner.userId, profilePublicId);
    return { publicId, profilePublicId };
  }

  async function openAuction(admin: SignedInUser, auctionPublicId: string) {
    const unapproved = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/open`)
      .set('Origin', ORIGIN);
    expect(unapproved.status).toBe(400);
    expect(unapproved.body.code).toBe('EVENT_HOSTING_APPROVAL_REQUIRED');
    const reviewed = await admin.agent
      .post(`/api/v1/admin/event-hosting/rounds/${auctionPublicId}/review`)
      .set('Origin', ORIGIN)
      .send({ decision: 'approve' });
    expect(reviewed.status).toBe(201);
    // Satisfy the configured threshold with real confirmed participation rows.
    // An administrator cannot bypass this requirement.
    const [round] = await created.db.sql<
      { event_id: string; minimum_registration_count: number }[]
    >`
      select event_id, minimum_registration_count from event_auctions
      where public_id = ${auctionPublicId}
    `;
    if (!round) throw new Error('AUCTION_TEST_ROUND_REQUIRED');
    for (let i = 0; i < round.minimum_registration_count; i += 1) {
      const email = `auction-attendee-${randomUUID()}@example.test`;
      const [participant] = await created.db.sql<{ id: string }[]>`
        insert into users (email, normalized_email, status)
        values (${email}, ${email}, 'active') returning id
      `;
      if (!participant) throw new Error('AUCTION_TEST_PARTICIPANT_REQUIRED');
      await created.db.sql`
        insert into event_participations (event_id, user_id, status)
        values (${round.event_id}, ${participant.id}, 'confirmed')
      `;
    }
    const opened = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/open`)
      .set('Origin', ORIGIN);
    expect(opened.status).toBe(201);
    const response = await admin.agent.get(`/api/v1/admin/auctions/${auctionPublicId}`);
    expect(response.status).toBe(200);
    return response.body.auction as { publicId: string; status: string };
  }

  async function closeAuction(admin: SignedInUser, auctionPublicId: string) {
    const response = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/close`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.auction as { publicId: string; status: string };
  }

  async function bid(
    actor: SignedInUser,
    auctionPublicId: string,
    profilePublicId: string,
    participantBenefit = BID_TERMS.participantBenefit,
    key: string = randomUUID(),
  ) {
    return actor.agent
      .post(`/api/v1/auctions/${auctionPublicId}/bids`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: profilePublicId,
        ...BID_TERMS,
        participantBenefit,
        idempotencyKey: key,
      });
  }

  it('enforces creation permissions, constraints, transitions and history', async () => {
    const admin = await signedInAt('auctionadmin');
    const provinceAdmin = await signedInAt('provinceadmin');
    const districtAdmin = await signedInAt('districtadmin');
    const user = await signedInAt('normaluser');
    await makePlatformRole(admin.userId, 'super_admin');
    await makePlatformRole(provinceAdmin.userId, 'province_admin');
    await makePlatformRole(districtAdmin.userId, 'district_admin');
    const event = await publishedEvent(user, admin);

    for (const actor of [provinceAdmin, districtAdmin, user]) {
      const forbidden = await actor.agent
        .post('/api/v1/admin/auctions')
        .set('Origin', ORIGIN)
        .send({
          eventPublicId: event.publicId,
          scope: 'district',
          minimumCapacity: 50,
          requiredParticipationCredits: 3,
          opensAt: OPEN_AT,
          closesAt: CLOSE_AT,
          paymentWindowHours: 24,
          requiredAmenitySlugs: [],
        });
      expect(forbidden.status).toBe(403);
    }

    const invalidTime = await admin.agent
      .post('/api/v1/admin/auctions')
      .set('Origin', ORIGIN)
      .send({
        eventPublicId: event.publicId,
        scope: 'district',
        minimumCapacity: 50,
        requiredParticipationCredits: 3,
        opensAt: CLOSE_AT,
        closesAt: OPEN_AT,
        paymentWindowHours: 24,
        requiredAmenitySlugs: [],
      });
    expect(invalidTime.status).toBe(400);

    const auction = await createAuction(admin, event.publicId);
    const duplicate = await admin.agent.post('/api/v1/admin/auctions').set('Origin', ORIGIN).send({
      eventPublicId: event.publicId,
      scope: 'district',
      minimumCapacity: 50,
      requiredParticipationCredits: 3,
      opensAt: OPEN_AT,
      closesAt: CLOSE_AT,
      paymentWindowHours: 24,
      requiredAmenitySlugs: [],
    });
    expect(duplicate.status).toBeGreaterThanOrEqual(400);
    await openAuction(admin, auction.publicId);
    const invalidOpen = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/open`)
      .set('Origin', ORIGIN);
    expect(invalidOpen.status).toBe(400);
    await closeAuction(admin, auction.publicId);

    const history = await created.db.sql<{ to_status: string }[]>`
      select h.to_status
      from auction_status_history h
      join event_auctions a on a.id = h.auction_id
      where a.public_id = ${auction.publicId}
      order by h.created_at asc, h.id asc
    `;
    expect(history.map((row) => row.to_status)).toEqual(['draft', 'open', 'closed']);
  });

  it('enforces eligibility, sealed-bid privacy, revisions and idempotent concurrent participation', async () => {
    const admin = await signedInAt('privacyadmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const owner = await signedInAt('ownerbid');
    const otherOwner = await signedInAt('otherbid');
    const staff = await signedInAt('staffbid');
    const auction = await createAuction(admin);
    await openAuction(admin, auction.publicId);
    const org = await activeBusiness(owner);
    const otherOrg = await activeBusiness(otherOwner);
    await created.db.sql`
      insert into organization_memberships (organization_id, profile_id, user_id, role, status)
      select o.id, op.id, ${staff.userId}, 'staff', 'active'
      from organizations o join organization_profiles op on op.organization_id = o.id
      where o.public_id = ${org.publicId}
      on conflict do nothing
    `;

    const staffBid = await bid(staff, auction.publicId, org.profilePublicId);
    expect(staffBid.status).toBe(403);
    expect(staffBid.body.code).toBe('AUCTION_FORBIDDEN');

    const parallel = await Promise.all([
      bid(
        owner,
        auction.publicId,
        org.profilePublicId,
        BID_TERMS.participantBenefit,
        'same-first-bid',
      ),
      bid(
        owner,
        auction.publicId,
        org.profilePublicId,
        BID_TERMS.participantBenefit,
        'same-first-bid',
      ),
    ]);
    expect(parallel.every((response) => response.status === 201)).toBe(true);
    expect(parallel[0]!.body.bid.publicId).toBe(parallel[1]!.body.bid.publicId);
    expect(
      (await purchases.service.account(owner.userId, org.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 7, reservedCredits: 3 });

    const updateOne = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        ...BID_TERMS,
        idempotencyKey: 'rev-key-1',
      });
    expect(updateOne.status).toBe(200);
    expect(updateOne.body.bid.amountKurus).toBeNull();
    const moneyUpdate = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        ...BID_TERMS,
        amountKurus: '12000',
        idempotencyKey: 'money-rejected',
      });
    expect(moneyUpdate.status).toBe(400);
    expect(moneyUpdate.body.code).toBe('PARTICIPATION_MONEY_BID_FORBIDDEN');
    expect(
      (await purchases.service.account(owner.userId, org.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 7, reservedCredits: 3 });
    const revisions = await created.db.sql<
      { participant_benefit: string; offer_terms_json: { facilityCommitments: string[] } }[]
    >`
      select r.participant_benefit, r.offer_terms_json
      from auction_bid_revisions r
      join auction_bids b on b.id = r.bid_id
      join event_auctions a on a.id = b.auction_id
      where a.public_id = ${auction.publicId}
      order by r.revision_number
    `;
    expect(revisions).toHaveLength(2);
    for (const revision of revisions) {
      expect(revision.participant_benefit).toBe(BID_TERMS.participantBenefit);
      expect(revision.offer_terms_json.facilityCommitments).toEqual(BID_TERMS.facilityCommitments);
    }
    const rivalBenefit = 'Other business participant benefit';
    const otherBid = await bid(
      otherOwner,
      auction.publicId,
      otherOrg.profilePublicId,
      rivalBenefit,
    );
    expect(otherBid.status).toBe(201);
    const otherBidPublicId = otherBid.body.bid.publicId as string;

    const mine = await owner.agent.get(`/api/v1/auctions/${auction.publicId}/bids/mine`);
    expect(mine.status).toBe(200);
    expect(
      mine.body.bid.revisions.map(
        (revision: { revisionNumber: number }) => revision.revisionNumber,
      ),
    ).toEqual([1, 2]);

    const businessView = await owner.agent.get(`/api/v1/auctions/${auction.publicId}`);
    expect(businessView.status).toBe(200);
    const businessViewBody = JSON.stringify(businessView.body);
    expect(businessViewBody).not.toContain(otherOrg.profilePublicId);
    // Sealed bid: the owner only ever sees their own bid, never the rival's.
    expect(businessViewBody).not.toContain(otherBidPublicId);
    expect(businessViewBody).not.toContain(rivalBenefit);
    expect(businessView.body.auction.myBid.publicId).toBe(parallel[0]!.body.bid.publicId);

    const adminOpenBids = await admin.agent.get(`/api/v1/admin/auctions/${auction.publicId}/bids`);
    expect(adminOpenBids.status).toBe(200);
    expect(
      adminOpenBids.body.bids.every((item: { amountKurus: null }) => item.amountKurus === null),
    ).toBe(true);

    await closeAuction(admin, auction.publicId);
    const closedUpdate = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        ...BID_TERMS,
        idempotencyKey: 'closed-update',
      });
    expect(closedUpdate.status).toBe(400);
    const adminClosedBids = await admin.agent.get(
      `/api/v1/admin/auctions/${auction.publicId}/bids`,
    );
    expect(
      adminClosedBids.body.bids.every((item: { amountKurus: null }) => item.amountKurus === null),
    ).toBe(true);
  });

  it('preserves reserved rights through correction and reapproval, then awards once without payment obligations', async () => {
    const admin = await signedInAt('winneradmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const firstOwner = await signedInAt('winnerone');
    const secondOwner = await signedInAt('winnertwo');
    const first = await activeBusiness(firstOwner);
    const second = await activeBusiness(secondOwner);
    const auction = await createAuction(admin);
    await openAuction(admin, auction.publicId);
    const firstBid = await bid(firstOwner, auction.publicId, first.profilePublicId);
    const secondBid = await bid(secondOwner, auction.publicId, second.profilePublicId);
    expect(firstBid.status).toBe(201);
    expect(secondBid.status).toBe(201);
    const select = (id: string) =>
      admin.agent
        .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
        .set('Origin', ORIGIN)
        .send({ bidPublicId: id, reason: 'Best participant package' });
    expect((await select(firstBid.body.bid.publicId)).status).toBe(400);
    await closeAuction(admin, auction.publicId);
    // An existing closed process awaiting its separate review keeps all reservations.
    await created.db.sql`update event_auctions set approval_status = 'pending_approval'
      where public_id = ${auction.publicId}`;
    const reviewPath = `/api/v1/admin/event-hosting/rounds/${auction.publicId}/review`;
    const correction = await admin.agent.post(reviewPath).set('Origin', ORIGIN).send({
      decision: 'request-changes',
      reason: 'Organizasyon açıklamasını netleştirin.',
    });
    expect(correction.status).toBe(201);
    expect(correction.body.round).toMatchObject({
      status: 'closed',
      approvalStatus: 'changes_requested',
      requirementsLocked: true,
    });
    const prematureSelection = await select(firstBid.body.bid.publicId);
    expect(prematureSelection.status).toBe(400);
    expect(prematureSelection.body.code).toBe('EVENT_HOSTING_APPROVAL_REQUIRED');
    const locked = await admin.agent
      .patch(`/api/v1/admin/auctions/${auction.publicId}`)
      .set('Origin', ORIGIN)
      .send({ minimumCapacity: 51 });
    expect(locked.status).toBe(400);
    expect(locked.body.code).toBe('EVENT_HOSTING_ROUND_MATERIAL_CHANGE_REQUIRES_CANCEL_REOPEN');
    const edited = await admin.agent
      .patch(`/api/v1/admin/auctions/${auction.publicId}`)
      .set('Origin', ORIGIN)
      .send({ organizationDescription: 'Katılımcılar için ayrılmış salonda buluşma.' });
    expect(edited.status).toBe(200);
    expect(edited.body.auction).toMatchObject({
      status: 'closed',
      approvalStatus: 'changes_requested',
    });
    for (const [owner, organization] of [
      [firstOwner, first],
      [secondOwner, second],
    ] as const) {
      expect(
        (await purchases.service.account(owner.userId, organization.profilePublicId)).account,
      ).toMatchObject({ availableCredits: 7, reservedCredits: 3 });
    }
    const resubmitted = await admin.agent
      .post(`/api/v1/event-hosting/rounds/${auction.publicId}/resubmit`)
      .set('Origin', ORIGIN);
    expect(resubmitted.status).toBe(201);
    expect(resubmitted.body.round).toMatchObject({
      status: 'closed',
      approvalStatus: 'pending_approval',
    });
    const approved = await admin.agent
      .post(reviewPath)
      .set('Origin', ORIGIN)
      .send({ decision: 'approve' });
    expect(approved.status).toBe(201);
    expect(approved.body.round).toMatchObject({ status: 'closed', approvalStatus: 'approved' });
    const preserved = await admin.agent.get(`/api/v1/admin/auctions/${auction.publicId}/bids`);
    expect(preserved.status).toBe(200);
    expect(preserved.body.bids.map((item: { publicId: string }) => item.publicId).sort()).toEqual(
      [firstBid.body.bid.publicId, secondBid.body.bid.publicId].sort(),
    );
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
          .set('Origin', ORIGIN)
          .send({ bidPublicId: firstBid.body.bid.publicId, reason: '' })
      ).status,
    ).toBe(400);
    const selected = await select(firstBid.body.bid.publicId);
    expect(selected.status).toBe(201);
    expect(selected.body.auction).toMatchObject({
      status: 'awarded',
      selectedBidPublicId: firstBid.body.bid.publicId,
      paymentObligation: null,
      paymentDueAt: null,
    });
    expect((await select(firstBid.body.bid.publicId)).status).toBe(201);
    expect((await select(secondBid.body.bid.publicId)).status).toBe(400);
    expect(
      (await purchases.service.account(firstOwner.userId, first.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 7, reservedCredits: 0 });
    expect(
      (await purchases.service.account(secondOwner.userId, second.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 10, reservedCredits: 0 });
    const [counts] = await created.db.sql`select
      (select count(*)::int from auction_payment_obligations where auction_id = a.id) as payments,
      (select count(*)::int from auction_penalties where auction_id = a.id) as penalties,
      (select count(*)::int from participation_movements where auction_id = a.id and type = 'CONSUME') as consumed,
      (select count(*)::int from participation_movements where auction_id = a.id and type = 'RELEASE') as released
      from event_auctions a where public_id = ${auction.publicId}`;
    expect(counts).toEqual({ payments: 0, penalties: 0, consumed: 1, released: 1 });
    const history = await created.db
      .sql`select h.to_status from auction_status_history h join event_auctions a on a.id = h.auction_id where a.public_id = ${auction.publicId}`;
    expect(history.map((r) => r.to_status)).toContain('awarded');
    expect(history.map((r) => r.to_status)).not.toContain('payment_pending');
  });

  it('keeps own-bid history readable during review without bypassing geography, membership or sealed privacy', async () => {
    const admin = await signedInAt('historyadmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const owner = await signedInAt('historyowner');
    const otherOwner = await signedInAt('historyother');
    const outsider = await signedInAt('historyoutsider');
    const elsewhere = await signedInAt('historyelsewhere', antalyaProvinceId, kepezDistrictId);
    const business = await activeBusiness(owner);
    const otherBusiness = await activeBusiness(otherOwner);
    await activeBusiness(outsider);
    await activeBusiness(elsewhere, { districtId: kepezDistrictId });
    const auction = await createAuction(admin);
    await openAuction(admin, auction.publicId);
    const ownBid = await bid(owner, auction.publicId, business.profilePublicId);
    const otherBid = await bid(
      otherOwner,
      auction.publicId,
      otherBusiness.profilePublicId,
      'PRIVATE_COMPETITOR_BENEFIT',
    );
    expect(ownBid.status).toBe(201);
    expect(otherBid.status).toBe(201);
    await created.db
      .sql`insert into organization_memberships (organization_id, user_id, role, status)
      select id, ${elsewhere.userId}, 'admin', 'active' from organizations
      where public_id = ${business.publicId}`;
    for (const eventStatus of ['published', 'changes_requested'] as const) {
      await created.db.sql`update events set status = ${eventStatus} where id = (
        select event_id from event_auctions where public_id = ${auction.publicId})`;
      for (const approvalStatus of ['pending_approval', 'changes_requested', 'rejected'] as const) {
        await created.db
          .sql`update event_auctions set status = 'draft', approval_status = ${approvalStatus}
          where public_id = ${auction.publicId}`;
        const list = await owner.agent.get('/api/v1/auctions?limit=30');
        expect(list.status).toBe(200);
        expect(list.body.auctions.map((item: { publicId: string }) => item.publicId)).toContain(
          auction.publicId,
        );
        const detail = await owner.agent.get(`/api/v1/auctions/${auction.publicId}`);
        expect(detail.status).toBe(200);
        expect(detail.body.auction).toMatchObject({ approvalStatus, eventStatus });
        for (const response of [list, detail]) {
          const serialized = JSON.stringify(response.body);
          expect(serialized).not.toContain(otherBusiness.profilePublicId);
          expect(serialized).not.toContain(otherBid.body.bid.publicId);
          expect(serialized).not.toContain('PRIVATE_COMPETITOR_BENEFIT');
        }
        for (const denied of [outsider, elsewhere]) {
          const deniedList = await denied.agent.get('/api/v1/auctions?limit=30');
          expect(deniedList.status).toBe(200);
          expect(
            deniedList.body.auctions.map((item: { publicId: string }) => item.publicId),
          ).not.toContain(auction.publicId);
          expect((await denied.agent.get(`/api/v1/auctions/${auction.publicId}`)).status).toBe(404);
        }
      }
    }
    // Owning another business still grants entry to the section, but no longer this history.
    await activeBusiness(owner);
    await created.db.sql`update organization_memberships set role = 'staff'
      where user_id = ${owner.userId} and organization_id = (
        select id from organizations where public_id = ${business.publicId})`;
    const removedAccess = await owner.agent.get('/api/v1/auctions?limit=30');
    expect(removedAccess.status).toBe(200);
    expect(
      removedAccess.body.auctions.map((item: { publicId: string }) => item.publicId),
    ).not.toContain(auction.publicId);
    expect((await owner.agent.get(`/api/v1/auctions/${auction.publicId}`)).status).toBe(404);
  });

  it('closes due credit auctions idempotently without manufacturing payment defaults or penalties', async () => {
    const admin = await signedInAt('workeradmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const owner = await signedInAt('workerowner');
    const org = await activeBusiness(owner);
    // Hosting cancellation supports group/platform events, not personal events.
    const event = await admin.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody({ organizerType: 'platform_admin' }));
    expect(event.status).toBe(201);
    expect(event.body.event.organizer.type).toBe('platform_admin');
    const auction = await createAuction(admin, event.body.event.publicId);
    await openAuction(admin, auction.publicId);
    expect((await bid(owner, auction.publicId, org.profilePublicId)).status).toBe(201);
    await created.db
      .sql`update event_auctions set closes_at = '2000-01-02T00:00:00.000Z' where public_id = ${auction.publicId}`;
    expect(await auctions.closeDueAuctions()).toBe(1);
    expect(await auctions.closeDueAuctions()).toBe(0);
    expect((await bid(owner, auction.publicId, org.profilePublicId)).status).toBe(400);
    expect(await auctions.defaultDuePayments()).toBe(0);
    expect(await auctions.defaultDuePayments()).toBe(0);
    const [row] = await created.db
      .sql`select status, payment_due_at from event_auctions where public_id = ${auction.publicId}`;
    expect(row).toMatchObject({ status: 'closed', payment_due_at: null });
    expect(
      await created.db
        .sql`select id from auction_penalties where auction_id = (select id from event_auctions where public_id = ${auction.publicId})`,
    ).toHaveLength(0);
    const cancel = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/cancel`)
      .set('Origin', ORIGIN)
      .send({ reason: 'No suitable date' });
    expect(cancel.status, JSON.stringify(cancel.body)).toBe(201);
    expect(
      (await purchases.service.account(owner.userId, org.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 10, reservedCredits: 0 });
  });

  it('persists organization brief, required facilities and code-holder benefits and enforces facility eligibility', async () => {
    const admin = await signedInAt('orgbriefadmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const event = await publishedEvent(await signedInAt('orgbriefevent'), admin);
    const createdAuction = await admin.agent
      .post('/api/v1/admin/auctions')
      .set('Origin', ORIGIN)
      .send({
        eventPublicId: event.publicId,
        scope: 'district',
        minimumCapacity: 120,
        requiredParticipationCredits: 3,
        opensAt: OPEN_AT,
        closesAt: CLOSE_AT,
        paymentWindowHours: 24,
        organizationDescription:
          'Şehir kahve buluşması. Amaç yerel işletmede sohbet ve ikram düzeni kurmak. İşletmeden oturma alanı, klima ve garson servisi beklenir.',
        requiredFacilities: {
          hasInternet: true,
          hasAirConditioning: true,
          serviceType: 'WAITER_SERVICE',
        },
        codeHolderBenefits: [
          {
            title: 'Sıcak içecek',
            description: 'Etkinlik kodunu gösteren katılımcıya bir adet sıcak içecek.',
          },
          {
            title: 'Ayrılmış bölüm',
            description: 'Kodlu katılımcılar için etkinliğe özel oturma alanı.',
          },
        ],
      });
    expect(createdAuction.status).toBe(201);
    const publicId = createdAuction.body.auction.publicId as string;
    expect(createdAuction.body.auction.organization.description).toContain('kahve');
    expect(createdAuction.body.auction.organization.venueName).toBeTruthy();
    expect(createdAuction.body.auction.organization.estimatedAttendees).toBe(100);
    expect(createdAuction.body.auction.requiredFacilities).toEqual({
      hasInternet: true,
      hasAirConditioning: true,
      serviceType: 'WAITER_SERVICE',
    });
    expect(createdAuction.body.auction.codeHolderBenefits).toHaveLength(2);

    const patched = await admin.agent
      .patch(`/api/v1/admin/auctions/${publicId}`)
      .set('Origin', ORIGIN)
      .send({
        organizationDescription:
          'Güncellenmiş organizasyon özeti. İşletmeden klima, internet ve garson servisi beklenir.',
        codeHolderBenefits: [
          { title: 'İkram tabağı', description: 'Kod gösteren katılımcıya küçük ikram tabağı.' },
        ],
      });
    expect(patched.status).toBe(200);
    expect(patched.body.auction.organization.description).toContain('Güncellenmiş');
    expect(patched.body.auction.codeHolderBenefits).toEqual([
      { title: 'İkram tabağı', description: 'Kod gösteren katılımcıya küçük ikram tabağı.' },
    ]);

    const reloaded = await admin.agent.get(`/api/v1/admin/auctions/${publicId}`);
    expect(reloaded.status).toBe(200);
    expect(reloaded.body.auction.organization.description).toContain('Güncellenmiş');
    expect(reloaded.body.auction.requiredFacilities.hasInternet).toBe(true);
    expect(reloaded.body.auction.codeHolderBenefits[0].title).toBe('İkram tabağı');

    await openAuction(admin, publicId);
    const owner = await signedInAt('orgbriefowner');
    const otherOwner = await signedInAt('orgbriefother');
    const low = await activeBusiness(owner, { maxCapacity: 90, amenity: false });
    const fit = await activeBusiness(otherOwner, { maxCapacity: 150, amenity: false });
    await created.db.sql`
      update organization_profiles
      set has_internet = true, has_air_conditioning = true, service_type = 'WAITER_SERVICE'
      where public_id = ${fit.profilePublicId}
    `;

    const blocked = await bid(
      owner,
      publicId,
      low.profilePublicId,
      'REJECTED_ELIGIBILITY_BENEFIT_MARKER',
    );
    expect(blocked.status).toBeGreaterThanOrEqual(400);
    expect(blocked.body.code).toBe('AUCTION_NOT_ELIGIBLE');

    const eligibility = await owner.agent.get(`/api/v1/auctions/${publicId}/eligibility`);
    expect(eligibility.status).toBe(200);
    expect(eligibility.body.eligibility.eligible).toBe(false);
    expect(eligibility.body.eligibility.reasons).toEqual(
      expect.arrayContaining(['CAPACITY_TOO_LOW', 'FACILITIES_MISSING']),
    );
    expect(
      eligibility.body.eligibility.checks.some(
        (item: { key: string; met: boolean }) => item.key === 'capacity' && item.met === false,
      ),
    ).toBe(true);

    const allowed = await bid(
      otherOwner,
      publicId,
      fit.profilePublicId,
      'Participant refreshments',
    );
    expect(allowed.status).toBe(201);

    const businessView = await otherOwner.agent.get(`/api/v1/auctions/${publicId}`);
    expect(businessView.status).toBe(200);
    expect(businessView.body.auction.organization.description).toContain('Güncellenmiş');
    expect(businessView.body.auction.codeHolderBenefits[0].title).toBe('İkram tabağı');
    expect(businessView.body.auction.myEligibility.eligible).toBe(true);
    expect(JSON.stringify(businessView.body)).not.toContain(low.profilePublicId);
    // The rejected bid must not leave a trace in the eligible rival's view.
    expect(JSON.stringify(businessView.body)).not.toContain('REJECTED_ELIGIBILITY_BENEFIT_MARKER');
    // The eligibility rejection must leave no bid behind for the ineligible business.
    const lowBids = await created.db.sql<{ public_id: string }[]>`
      select b.public_id
      from auction_bids b
      join event_auctions a on a.id = b.auction_id
      join organization_profiles op on op.id = b.organization_profile_id
      where a.public_id = ${publicId} and op.public_id = ${low.profilePublicId}
    `;
    expect(lowBids).toHaveLength(0);
  });

  it('filters the admin auction list by status and rejects unknown statuses', async () => {
    const admin = await signedInAt('filteradmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const draft = await createAuction(admin);
    const opened = await createAuction(admin);
    await openAuction(admin, opened.publicId);

    const ids = (body: unknown) =>
      (body as { auctions: { publicId: string; status: string }[] }).auctions;

    const drafts = await admin.agent.get('/api/v1/admin/auctions?status=draft&limit=30');
    expect(drafts.status).toBe(200);
    expect(drafts.headers['cache-control']).toContain('no-store');
    expect(ids(drafts.body).every((auction) => auction.status === 'draft')).toBe(true);
    expect(ids(drafts.body).map((auction) => auction.publicId)).toContain(draft.publicId);
    expect(ids(drafts.body).map((auction) => auction.publicId)).not.toContain(opened.publicId);

    const open = await admin.agent.get('/api/v1/admin/auctions?status=open&limit=30');
    expect(open.status).toBe(200);
    expect(ids(open.body).every((auction) => auction.status === 'open')).toBe(true);
    expect(ids(open.body).map((auction) => auction.publicId)).toContain(opened.publicId);
    expect(ids(open.body).map((auction) => auction.publicId)).not.toContain(draft.publicId);

    // Filtresiz liste her iki ihaleyi de içerir.
    const all = await admin.agent.get('/api/v1/admin/auctions?limit=30');
    expect(all.status).toBe(200);
    expect(ids(all.body).map((auction) => auction.publicId)).toEqual(
      expect.arrayContaining([draft.publicId, opened.publicId]),
    );

    // Tanımsız durum sessizce yok sayılmaz; istek reddedilir.
    const unknown = await admin.agent.get('/api/v1/admin/auctions?status=not_a_status');
    expect(unknown.status).toBe(400);
  });
});
