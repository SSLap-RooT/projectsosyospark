import { afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient } from '@sosyospark/database';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { EventsRepository } from '../events/events.repository.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventHostingService } from './event-hosting.service.js';

const env = loadDatabaseEnv(process.env);
const database = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 2 });
const service = new EventHostingService(database, new FinancialLedgerService(database));
const eventsRepository = new EventsRepository(database);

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

  const [admin] = await database.sql<{ userId: string; changedAt: Date | string }[]>`
    select pra.user_id as "userId", ul.changed_at as "changedAt"
    from platform_role_assignments pra
    join users u on u.id = pra.user_id and u.status = 'active'
    join user_locations ul on ul.user_id = pra.user_id
    where pra.role = 'super_admin' and pra.active = true and pra.revoked_at is null
    order by pra.created_at asc
    limit 1
  `;
  if (!admin) throw new Error('FREE_HOSTING_TEST_REQUIRES_SUPER_ADMIN');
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
  const slug = `free-host-${label}-${crypto.randomUUID()}`.toLowerCase();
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

afterAll(async () => {
  await database.close();
});

describe('free hosting offers', () => {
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
    await service.openRound(managerScope, groupRound.publicId, {});
    const systemRound = await service.createRound(adminScope, {
      eventPublicId: systemEvent.publicId,
      mode: 'hosting_offers',
      opensAt,
      closesAt,
      minimumCapacity: 6,
      requiredFacilities: { hasInternet: true },
    });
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
    await eventsRepository.updateEvent(
      groupEvent.slug,
      { startsAt: new Date(changedStart) },
      managerScope,
      new Date(),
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
