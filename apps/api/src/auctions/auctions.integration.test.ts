import { registerMember } from '../auth/test-register-member.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { AuctionsService } from './auctions.service.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p12${randomUUID().slice(0, 8)}`;
const OPEN_AT = '2000-01-01T00:00:00.000Z';
const CLOSE_AT = '2099-01-01T00:00:00.000Z';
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
    startsAt: '2099-05-01T10:00:00.000Z',
    endsAt: '2099-05-01T12:00:00.000Z',
    registrationDeadline: '2099-05-01T09:00:00.000Z',
    venueName: `Venue ${eventCounter}`,
    addressText: `Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

describe('API auctions integration technical acceptance', () => {
  let created: CreatedApi;
  let auctions: AuctionsService;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;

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
    }
  });

  afterAll(async () => {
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
    const response = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody());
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
      set status = 'active', verified = true, max_capacity = ${params.maxCapacity ?? 100}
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
    return { publicId, profilePublicId };
  }

  async function openAuction(admin: SignedInUser, auctionPublicId: string) {
    const response = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/open`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(201);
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
    amountKurus = '10000',
    key: string = randomUUID(),
  ) {
    return actor.agent
      .post(`/api/v1/auctions/${auctionPublicId}/bids`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: profilePublicId,
        amountKurus,
        ...BID_TERMS,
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

  it('enforces eligibility, sealed-bid privacy, revision idempotency and concurrency', async () => {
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
      bid(owner, auction.publicId, org.profilePublicId, '10000', 'same-first-bid'),
      bid(owner, auction.publicId, org.profilePublicId, '10000', 'same-first-bid'),
    ]);
    expect(parallel.filter((response) => response.status === 201)).toHaveLength(1);
    expect(parallel.filter((response) => response.status === 409)).toHaveLength(1);

    const updateOne = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        amountKurus: '12000',
        ...BID_TERMS,
        idempotencyKey: 'rev-key-1',
      });
    expect(updateOne.status).toBe(200);
    const updateRepeat = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        amountKurus: '12000',
        ...BID_TERMS,
        idempotencyKey: 'rev-key-1',
      });
    expect(updateRepeat.status).toBe(200);
    const updateConflict = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        amountKurus: '13000',
        ...BID_TERMS,
        idempotencyKey: 'rev-key-1',
      });
    expect(updateConflict.status).toBe(409);
    const termsConflict = await owner.agent
      .patch(`/api/v1/auctions/${auction.publicId}/bids/mine`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        amountKurus: '12000',
        ...BID_TERMS,
        participantBenefit: 'A different participant benefit',
        idempotencyKey: 'rev-key-1',
      });
    expect(termsConflict.status).toBe(409);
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
    await bid(otherOwner, auction.publicId, otherOrg.profilePublicId, '9000');

    const mine = await owner.agent.get(`/api/v1/auctions/${auction.publicId}/bids/mine`);
    expect(mine.status).toBe(200);
    expect(
      mine.body.bid.revisions.map(
        (revision: { revisionNumber: number }) => revision.revisionNumber,
      ),
    ).toEqual([1, 2]);

    const businessView = await owner.agent.get(`/api/v1/auctions/${auction.publicId}`);
    expect(businessView.status).toBe(200);
    expect(JSON.stringify(businessView.body)).not.toContain(otherOrg.profilePublicId);
    expect(JSON.stringify(businessView.body)).not.toContain('9000');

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
        amountKurus: '14000',
        ...BID_TERMS,
        idempotencyKey: 'closed-update',
      });
    expect(closedUpdate.status).toBe(400);
    const adminClosedBids = await admin.agent.get(
      `/api/v1/admin/auctions/${auction.publicId}/bids`,
    );
    expect(
      adminClosedBids.body.bids.some(
        (item: { amountKurus: string }) => item.amountKurus === '12000',
      ),
    ).toBe(true);
  });

  it('creates manual winner payment obligations, handles default and allows remaining bid selection', async () => {
    const admin = await signedInAt('winneradmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const firstOwner = await signedInAt('winnerone');
    const secondOwner = await signedInAt('winnertwo');
    const firstOrg = await activeBusiness(firstOwner);
    const secondOrg = await activeBusiness(secondOwner);
    const auction = await createAuction(admin);
    await openAuction(admin, auction.publicId);
    const firstBid = await bid(firstOwner, auction.publicId, firstOrg.profilePublicId, '10000');
    const secondBid = await bid(secondOwner, auction.publicId, secondOrg.profilePublicId, '20000');
    expect(firstBid.status).toBe(201);
    expect(secondBid.status).toBe(201);

    const earlyWinner = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: firstBid.body.bid.publicId, reason: 'manual lower bid' });
    expect(earlyWinner.status).toBe(400);
    await closeAuction(admin, auction.publicId);
    const missingReason = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: firstBid.body.bid.publicId });
    expect(missingReason.status).toBe(400);
    const selected = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: firstBid.body.bid.publicId, reason: 'manual lower bid' });
    expect(selected.status, JSON.stringify(selected.body)).toBe(201);
    expect(selected.body.auction.status).toBe('payment_pending');
    expect(selected.body.auction.selectedBidPublicId).toBe(firstBid.body.bid.publicId);
    expect(selected.body.auction.paymentObligation.amountDueKurus).toBe('10000');

    const defaulted = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/payment/mark-default`)
      .set('Origin', ORIGIN);
    expect(defaulted.status).toBe(201);
    expect(defaulted.body.auction.status).toBe('payment_defaulted');
    const reselectDefaulted = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: firstBid.body.bid.publicId, reason: 'try defaulted again' });
    expect(reselectDefaulted.status).toBe(400);
    const selectedSecond = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: secondBid.body.bid.publicId, reason: 'remaining eligible' });
    expect(selectedSecond.status, JSON.stringify(selectedSecond.body)).toBe(201);
    const confirmed = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/payment/confirm-manual`)
      .set('Origin', ORIGIN);
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.auction.status).toBe('awarded');

    const history = await created.db.sql<{ to_status: string }[]>`
      select h.to_status
      from auction_status_history h
      join event_auctions a on a.id = h.auction_id
      where a.public_id = ${auction.publicId}
      order by h.created_at asc, h.id asc
    `;
    expect(history.map((row) => row.to_status)).toContain('payment_pending');
    expect(history.map((row) => row.to_status)).toContain('payment_defaulted');
    expect(history.map((row) => row.to_status)).toContain('awarded');
  });

  it('runs close/default reconciliation idempotently from database source of truth', async () => {
    const admin = await signedInAt('workeradmin');
    await makePlatformRole(admin.userId, 'super_admin');
    const owner = await signedInAt('workerowner');
    const org = await activeBusiness(owner);
    const auction = await createAuction(admin);
    await openAuction(admin, auction.publicId);
    await created.db
      .sql`update event_auctions set closes_at = '2000-01-02T00:00:00.000Z' where public_id = ${auction.publicId}`;
    expect(await auctions.closeDueAuctions()).toBe(1);
    expect(await auctions.closeDueAuctions()).toBe(0);
    const submitted = await owner.agent
      .post(`/api/v1/auctions/${auction.publicId}/bids`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        amountKurus: '10000',
        ...BID_TERMS,
      });
    expect(submitted.status).toBe(400);

    await created.db
      .sql`update event_auctions set status = 'open', closes_at = ${CLOSE_AT} where public_id = ${auction.publicId}`;
    const liveBid = await bid(owner, auction.publicId, org.profilePublicId, '10000');
    expect(liveBid.status).toBe(201);
    await closeAuction(admin, auction.publicId);
    const selected = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: liveBid.body.bid.publicId, reason: 'deadline test' });
    expect(selected.status, JSON.stringify(selected.body)).toBe(201);
    await created.db.sql`
      update auction_payment_obligations
      set due_at = '2000-01-03T00:00:00.000Z'
      where public_id = ${selected.body.auction.paymentObligation.publicId}
    `;
    expect(await auctions.defaultDuePayments()).toBe(1);
    expect(await auctions.defaultDuePayments()).toBe(0);
    const penalties = await created.db.sql<{ count: string }[]>`
      select count(*) from auction_penalties ap
      join event_auctions a on a.id = ap.auction_id
      where a.public_id = ${auction.publicId} and ap.status = 'active'
    `;
    expect(Number(penalties[0]?.count ?? 0)).toBe(1);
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

    const blocked = await bid(owner, publicId, low.profilePublicId, '11000');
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

    const allowed = await bid(otherOwner, publicId, fit.profilePublicId, '15000');
    expect(allowed.status).toBe(201);

    const businessView = await otherOwner.agent.get(`/api/v1/auctions/${publicId}`);
    expect(businessView.status).toBe(200);
    expect(businessView.body.auction.organization.description).toContain('Güncellenmiş');
    expect(businessView.body.auction.codeHolderBenefits[0].title).toBe('İkram tabağı');
    expect(businessView.body.auction.myEligibility.eligible).toBe(true);
    expect(JSON.stringify(businessView.body)).not.toContain(low.profilePublicId);
    expect(JSON.stringify(businessView.body)).not.toContain('11000');
  });
});
