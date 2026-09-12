import { afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient } from '@sosyospark/database';
import { FinancialLedgerService } from '../finance/finance.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventsRepository } from '../events/events.repository.js';
import { EventHostingService } from './event-hosting.service.js';

const env = loadDatabaseEnv(process.env);
const database = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 2 });
const ledger = new FinancialLedgerService(database);
const service = new EventHostingService(database, ledger);
const events = new EventsRepository(database);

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
  const [base] = await database.sql<BaseFixture[]>`
    select p.id as "provinceId", d.id as "districtId", p.slug as "provinceSlug",
      d.slug as "districtSlug", ec.id as "categoryId"
    from provinces p
    join lateral (select id, slug from districts where province_id = p.id order by id limit 1) d on true
    join lateral (select id from event_categories where active = true order by position, id limit 1) ec on true
    order by p.id limit 1
  `;
  if (!base) throw new Error('SEALED_HOSTING_TEST_REQUIRES_LOCATION');
  const [admin] = await database.sql<{ userId: string }[]>`
    select pra.user_id as "userId"
    from platform_role_assignments pra
    join users u on u.id = pra.user_id and u.status = 'active'
    where pra.role = 'super_admin' and pra.active = true and pra.revoked_at is null
    order by pra.created_at limit 1
  `;
  if (!admin) throw new Error('SEALED_HOSTING_TEST_REQUIRES_SUPER_ADMIN');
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
  await database.close();
});

describe('sealed paid hosting bids', () => {
  it('keeps bids sealed and creates only an immutable provisional winner obligation', async () => {
    const { base, adminScope } = await fixtures();
    const ownerA = await createUser('sealed-owner-a');
    const ownerB = await createUser('sealed-owner-b');
    const outsider = await createUser('sealed-outsider');
    const profileA = await createBusiness(ownerA, base, 'A');
    const profileB = await createBusiness(ownerB, base, 'B');
    const businessScopeA = scope(ownerA, base);
    const businessScopeB = scope(ownerB, base);
    const outsiderScope = scope(outsider, base);
    const startsAt = '2037-08-18T12:00:00.000Z';
    const endsAt = '2037-08-18T15:00:00.000Z';
    const event = await createEvent(
      adminScope.userId,
      base,
      'sealed_hosting_bid',
      startsAt,
      endsAt,
    );

    for (let index = 0; index < 25; index += 1) {
      const participant = await createUser(`sealed-participant-${index}`);
      await database.sql`
        insert into event_participations (event_id, user_id, status)
        values (${event.id}, ${participant}, 'confirmed')
      `;
    }

    const round = await service.createRound(adminScope, {
      eventPublicId: event.publicId,
      mode: 'sealed_hosting_bid',
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
      minimumCapacity: 30,
      requiredFacilities: { hasInternet: true, hasAirConditioning: true },
    });
    await service.openRound(adminScope, round.publicId, {});

    const lowerBid = await service.submitBid(businessScopeA, round.publicId, {
      businessProfilePublicId: profileA.publicId,
      hostingFeeOfferKurus: '10000',
      committedCapacity: 40,
      participantBenefit: 'One complimentary beverage per participant.',
      facilityCommitments: ['Dedicated room', 'Wi-Fi and air conditioning'],
      message: 'Lower financial offer with a complete participant package.',
    });
    const higherBid = await service.submitBid(businessScopeB, round.publicId, {
      businessProfilePublicId: profileB.publicId,
      hostingFeeOfferKurus: '50000',
      committedCapacity: 50,
      participantBenefit: 'Ten percent menu discount.',
      facilityCommitments: ['Reserved floor', 'Wi-Fi and air conditioning'],
    });

    await expect(
      service.submitBid(businessScopeA, round.publicId, {
        businessProfilePublicId: profileA.publicId,
        hostingFeeOfferKurus: '11000',
        committedCapacity: 40,
        participantBenefit: 'Duplicate bid.',
        facilityCommitments: ['Duplicate commitment'],
      }),
    ).rejects.toMatchObject({ status: 409 });

    const ownerView = await service.getRound(businessScopeA, round.publicId, false);
    expect(ownerView).toMatchObject({ myBid: { hostingFeeOfferKurus: '10000' } });
    expect(JSON.stringify(ownerView)).not.toContain('50000');
    expect(JSON.stringify(ownerView)).not.toContain('Ten percent menu discount.');
    expect(ownerView).not.toHaveProperty('bidCount');
    expect(ownerView).not.toHaveProperty('rank');

    await expect(service.getRound(outsiderScope, round.publicId, false)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      service.updateBid(outsiderScope, round.publicId, lowerBid.publicId, {
        participantBenefit: 'Unauthorized inspection through update.',
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(service.getRound(adminScope, round.publicId, true)).rejects.toMatchObject({
      response: { code: 'EVENT_HOSTING_SEALED_BIDS_NOT_REVEALED' },
    });

    await service.closeRound(adminScope, round.publicId, 'Compare eligible bids.');
    await expect(
      service.updateBid(businessScopeA, round.publicId, lowerBid.publicId, {
        hostingFeeOfferKurus: '90000',
      }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_ROUND_NOT_OPEN' } });

    const adminView = await service.getRound(adminScope, round.publicId, true);
    if (!('bids' in adminView) || !adminView.bids) {
      throw new Error('SEALED_HOSTING_ADMIN_BIDS_NOT_RETURNED');
    }
    expect(adminView.bids).toHaveLength(2);
    expect(adminView.bids).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          publicId: lowerBid.publicId,
          hostingFeeOfferKurus: '10000',
          facilityMatch: true,
          businessVerification: expect.objectContaining({ verified: true }),
          hostingHistory: expect.objectContaining({ completedHostingCount: 0 }),
        }),
        expect.objectContaining({
          publicId: higherBid.publicId,
          hostingFeeOfferKurus: '50000',
        }),
      ]),
    );
    expect(JSON.stringify(adminView)).not.toContain('score');
    expect(JSON.stringify(adminView)).not.toContain('rank');

    await database.sql`
      update organization_profiles set max_capacity = 20, facilities_updated_at = now()
      where id = ${profileA.id}
    `;
    await expect(
      service.selectHost(
        adminScope,
        round.publicId,
        lowerBid.publicId,
        'Lower bid has the stronger participant benefit.',
      ),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE' } });
    await database.sql`
      update organization_profiles set max_capacity = 80, facilities_updated_at = now()
      where id = ${profileA.id}
    `;

    const conflictEvent = await createEvent(
      adminScope.userId,
      base,
      'direct_venue',
      startsAt,
      endsAt,
    );
    const conflictAssignment = await service.assignDirectHost(
      adminScope,
      conflictEvent.publicId,
      profileA.publicId,
      'Create a real schedule conflict fixture.',
    );
    await expect(
      service.selectHost(
        adminScope,
        round.publicId,
        lowerBid.publicId,
        'Selection must recheck schedule conflicts.',
      ),
    ).rejects.toMatchObject({ response: { code: 'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE' } });
    await service.cancelAssignment(adminScope, conflictAssignment.publicId, 'Clear test conflict.');

    const provisional = await service.selectHost(
      adminScope,
      round.publicId,
      lowerBid.publicId,
      'Lower bid selected for stronger participant value and complete facilities.',
    );
    expect(provisional).toMatchObject({
      status: 'provisional',
      financialBidAmountKurus: '10000',
      participantBenefit: 'One complimentary beverage per participant.',
      reservedCapacity: 40,
      paymentState: 'payment_pending',
    });

    const [effects] = await database.sql<
      {
        officialAssignments: number;
        provisionalWinners: number;
        selectedObligations: number;
        loserObligations: number;
        selectedStatus: string;
        loserStatus: string;
        ledgerTransactions: number;
        auditReasons: number;
      }[]
    >`
      select
        (select count(*)::int from event_host_assignments where event_id = ${event.id})
          as "officialAssignments",
        (select count(*)::int from event_host_provisional_winners
          where event_id = ${event.id} and state = 'payment_pending') as "provisionalWinners",
        (select count(*)::int from auction_payment_obligations apo
          join auction_bids b on b.id = apo.bid_id where b.public_id = ${lowerBid.publicId})
          as "selectedObligations",
        (select count(*)::int from auction_payment_obligations apo
          join auction_bids b on b.id = apo.bid_id where b.public_id = ${higherBid.publicId})
          as "loserObligations",
        (select status::text from auction_bids where public_id = ${lowerBid.publicId})
          as "selectedStatus",
        (select status::text from auction_bids where public_id = ${higherBid.publicId})
          as "loserStatus",
        (select count(*)::int from ledger_transactions
          where correlation_id = ${round.publicId}) as "ledgerTransactions",
        (select count(*)::int from admin_audit_events
          where action = 'hosting.provisional_winner.selected'
            and target_public_id = ${provisional.publicId}
            and metadata->>'reason' = 'Lower bid selected for stronger participant value and complete facilities.')
          as "auditReasons"
    `;
    expect(effects).toEqual({
      officialAssignments: 0,
      provisionalWinners: 1,
      selectedObligations: 1,
      loserObligations: 0,
      selectedStatus: 'selected',
      loserStatus: 'not_selected',
      ledgerTransactions: 0,
      auditReasons: 1,
    });

    await database.sql`
      update organization_profiles
      set display_name = 'Changed profile name', has_internet = false, facilities_updated_at = now()
      where id = ${profileA.id}
    `;
    const [snapshot] = await database.sql<
      { venueName: string; participantBenefit: string; amount: string; terms: unknown }[]
    >`
      select official_venue_snapshot->>'venueName' as "venueName",
        participant_benefit_snapshot as "participantBenefit",
        financial_bid_amount_kurus::text as amount,
        relevant_offer_terms_snapshot as terms
      from event_host_provisional_winners where public_id = ${provisional.publicId}
    `;
    expect(snapshot).toMatchObject({
      venueName: 'Sealed Venue A',
      participantBenefit: 'One complimentary beverage per participant.',
      amount: '10000',
      terms: { facilityCommitments: ['Dedicated room', 'Wi-Fi and air conditioning'] },
    });
    await expect(
      database.sql`
        update event_host_provisional_winners
        set participant_benefit_snapshot = 'Mutated snapshot'
        where public_id = ${provisional.publicId}
      `,
    ).rejects.toMatchObject({ code: '23514' });

    await database.sql`
      update organization_profiles
      set display_name = 'Sealed Venue A', has_internet = true, facilities_updated_at = now()
      where id = ${profileA.id}
    `;
    await ledger.confirmAuctionManualEft(round.publicId, adminScope.userId);
    await ledger.confirmAuctionManualEft(round.publicId, adminScope.userId);
    const [paid] = await database.sql<
      {
        officialAssignments: number;
        provisionalState: string;
        obligationStatus: string;
        paymentState: string;
        finalizationAudits: number;
      }[]
    >`
      select
        (select count(*)::int from event_host_assignments
          where event_id = ${event.id} and status = 'active') as "officialAssignments",
        (select state from event_host_provisional_winners
          where public_id = ${provisional.publicId}) as "provisionalState",
        (select apo.status::text from auction_payment_obligations apo
          join auction_bids b on b.id = apo.bid_id
          where b.public_id = ${lowerBid.publicId}) as "obligationStatus",
        (select payment_state::text from event_host_assignments
          where public_id = ${provisional.publicId}) as "paymentState",
        (select count(*)::int from admin_audit_events
          where action = 'hosting.official_host.finalized'
            and target_public_id = ${provisional.publicId}) as "finalizationAudits"
    `;
    expect(paid).toEqual({
      officialAssignments: 1,
      provisionalState: 'promoted',
      obligationStatus: 'confirmed',
      paymentState: 'paid',
      finalizationAudits: 1,
    });

    await service.cancelAssignmentsForEvent(
      adminScope,
      event.publicId,
      'Organizer cancelled without business fault.',
    );
    const cancelled = await service.getAssignment(provisional.publicId);
    expect(cancelled).toMatchObject({ status: 'cancelled', paymentState: 'refund_pending' });
    const [refundPath] = await database.sql<
      { activeAssignments: number; refundPending: number; reversalCount: number }[]
    >`
      select
        (select count(*)::int from event_host_assignments
          where event_id = ${event.id} and status = 'active') as "activeAssignments",
        (select count(*)::int from event_host_assignments
          where public_id = ${provisional.publicId} and payment_state = 'refund_pending')
          as "refundPending",
        (select count(*)::int from ledger_transactions
          where transaction_type = 'reversal'
            and correlation_id = (
              select lt.public_id::text from event_host_assignments eha
              join ledger_transactions lt on lt.id = eha.payment_ledger_transaction_id
              where eha.public_id = ${provisional.publicId}
            )) as "reversalCount"
    `;
    expect(refundPath).toEqual({ activeAssignments: 0, refundPending: 1, reversalCount: 0 });
  });

  it('keeps failed payment provisional and sends winner withdrawal to admin review without a hardcoded penalty', async () => {
    const { base, adminScope } = await fixtures();
    const owner = await createUser('sealed-withdraw-owner');
    const nextOwner = await createUser('sealed-next-owner');
    const profile = await createBusiness(owner, base, 'withdraw');
    const nextProfile = await createBusiness(nextOwner, base, 'next');
    const event = await createEvent(
      adminScope.userId,
      base,
      'sealed_hosting_bid',
      '2038-08-18T12:00:00.000Z',
      '2038-08-18T15:00:00.000Z',
    );
    for (let index = 0; index < 25; index += 1) {
      const participant = await createUser(`sealed-withdraw-participant-${index}`);
      await database.sql`
        insert into event_participations (event_id, user_id, status)
        values (${event.id}, ${participant}, 'confirmed')
      `;
    }
    const round = await service.createRound(adminScope, {
      eventPublicId: event.publicId,
      mode: 'sealed_hosting_bid',
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
      minimumCapacity: 30,
      requiredFacilities: { hasInternet: true, hasAirConditioning: true },
    });
    await service.openRound(adminScope, round.publicId, {});
    const bid = await service.submitBid(scope(owner, base), round.publicId, {
      businessProfilePublicId: profile.publicId,
      hostingFeeOfferKurus: '25000',
      committedCapacity: 40,
      participantBenefit: 'Complimentary beverage.',
      facilityCommitments: ['Reserved room', 'Wi-Fi and air conditioning'],
    });
    const nextBid = await service.submitBid(scope(nextOwner, base), round.publicId, {
      businessProfilePublicId: nextProfile.publicId,
      hostingFeeOfferKurus: '30000',
      committedCapacity: 45,
      participantBenefit: 'Participant menu discount.',
      facilityCommitments: ['Reserved floor', 'Wi-Fi and air conditioning'],
    });
    await service.closeRound(adminScope, round.publicId, 'Select the provisional winner.');
    const provisional = await service.selectHost(
      adminScope,
      round.publicId,
      bid.publicId,
      'Eligible winner for payment failure coverage.',
    );

    await expect(ledger.payAuctionFromBusinessBalance(round.publicId, owner)).rejects.toMatchObject(
      {
        response: { code: 'INSUFFICIENT_BUSINESS_BALANCE' },
      },
    );
    const [failedPayment] = await database.sql<
      { assignments: number; provisionalState: string; obligationStatus: string }[]
    >`
      select
        (select count(*)::int from event_host_assignments where event_id = ${event.id})
          as assignments,
        (select state from event_host_provisional_winners where public_id = ${provisional.publicId})
          as "provisionalState",
        (select status::text from auction_payment_obligations
          where auction_id = (select id from event_auctions where public_id = ${round.publicId}))
          as "obligationStatus"
    `;
    expect(failedPayment).toEqual({
      assignments: 0,
      provisionalState: 'payment_pending',
      obligationStatus: 'pending',
    });

    await service.withdrawSelectedHost(
      scope(owner, base),
      provisional.publicId,
      'Business can no longer host the event.',
    );
    const [withdrawal] = await database.sql<
      {
        provisionalState: string;
        obligationStatus: string;
        roundStatus: string;
        penaltyCount: number;
        reviewAuditCount: number;
      }[]
    >`
      select
        (select state from event_host_provisional_winners where public_id = ${provisional.publicId})
          as "provisionalState",
        (select status::text from auction_payment_obligations
          where auction_id = (select id from event_auctions where public_id = ${round.publicId}))
          as "obligationStatus",
        (select status::text from event_auctions where public_id = ${round.publicId})
          as "roundStatus",
        (select count(*)::int from auction_penalties
          where auction_id = (select id from event_auctions where public_id = ${round.publicId}))
          as "penaltyCount",
        (select count(*)::int from admin_audit_events
          where action = 'hosting.withdrawal.admin_review_requested'
            and target_public_id = ${provisional.publicId}) as "reviewAuditCount"
    `;
    expect(withdrawal).toEqual({
      provisionalState: 'cancelled',
      obligationStatus: 'cancelled',
      roundStatus: 'payment_defaulted',
      penaltyCount: 0,
      reviewAuditCount: 1,
    });

    const nextProvisional = await service.selectHost(
      adminScope,
      round.publicId,
      nextBid.publicId,
      'Next eligible selection after business withdrawal review.',
    );
    const accounts = await database.sql.begin(async (sql) => ({
      cash: await ledger.ensurePlatformAccount(sql, 'platform_cash_eft'),
      wallet: await ledger.ensureBusinessWalletAccount(sql, nextProfile.id),
    }));
    await ledger.post({
      transactionType: 'test_business_wallet_credit',
      correlationId: nextProvisional.publicId,
      idempotencyActorId: adminScope.userId,
      idempotencyOperation: 'test.business_wallet.credit',
      idempotencyKey: nextProvisional.publicId,
      descriptionCode: 'test_business_wallet_credit',
      createdByUserId: adminScope.userId,
      entries: [
        { accountId: accounts.cash, direction: 'debit', amountKurus: '30000' },
        { accountId: accounts.wallet, direction: 'credit', amountKurus: '30000' },
      ],
    });
    await ledger.payAuctionFromBusinessBalance(round.publicId, nextOwner);
    const publicEventRow = await events.findByPublicIdForAdmin(event.publicId, adminScope.userId);
    expect(publicEventRow).toMatchObject({
      venueName: null,
      officialHostAssignmentPublicId: nextProvisional.publicId,
      officialHostBusinessProfilePublicId: nextProfile.publicId,
      officialHostVenueName: 'Sealed Venue next',
      officialHostAddressText: 'Address next',
      officialHostParticipantBenefit: 'Participant menu discount.',
    });
    const refunded = await service.cancelAssignment(
      adminScope,
      nextProvisional.publicId,
      'Event system cancellation without business fault.',
    );
    expect(refunded).toMatchObject({ status: 'cancelled', paymentState: 'refunded' });
    const [walletRefund] = await database.sql<
      { balance: string; reversals: number; activeAssignments: number }[]
    >`
      select
        (select balance_kurus::text from wallet_balance_snapshots where account_id = ${accounts.wallet})
          as balance,
        (select count(*)::int from ledger_transactions
          where transaction_type = 'reversal' and correlation_id = (
            select lt.public_id::text from event_host_assignments eha
            join ledger_transactions lt on lt.id = eha.payment_ledger_transaction_id
            where eha.public_id = ${nextProvisional.publicId}
          )) as reversals,
        (select count(*)::int from event_host_assignments
          where event_id = ${event.id} and status = 'active') as "activeAssignments"
    `;
    expect(walletRefund).toEqual({ balance: '30000', reversals: 1, activeAssignments: 0 });
  });
});
