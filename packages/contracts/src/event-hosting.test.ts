import { describe, expect, it } from 'vitest';
import {
  businessEventHostingRoundSchema,
  eventHostAssignmentSchema,
  eventHostingOfferSchema,
  eventHostingSettingsSchema,
  sealedHostingBidSchema,
  selectEventHostRequestSchema,
  submitSealedHostingBidRequestSchema,
  submitEventHostingOfferRequestSchema,
  updateEventHostingSettingsRequestSchema,
} from './event-hosting.js';
import { createEventRequestSchema } from './events.js';

const eventPublicId = '11111111-1111-4111-8111-111111111111';
const roundPublicId = '22222222-2222-4222-8222-222222222222';
const businessPublicId = '33333333-3333-4333-8333-333333333333';
const offerPublicId = '44444444-4444-4444-8444-444444444444';
const userId = '55555555-5555-4555-8555-555555555555';
const now = '2026-08-18T12:00:00.000Z';

const eventBase = {
  title: 'Hosting contract event',
  description: 'Hosting contract validation event description.',
  categorySlug: 'community',
  organizerType: 'user' as const,
  scope: 'district' as const,
  capacity: 100,
  startsAt: '2026-09-18T12:00:00.000Z',
  endsAt: '2026-09-18T15:00:00.000Z',
  registrationDeadline: '2026-09-17T12:00:00.000Z',
};

describe('event hosting contracts', () => {
  it('treats hosting mode as explicit source of truth instead of deriving it from capacity', () => {
    const smallSealed = createEventRequestSchema.parse({
      ...eventBase,
      capacity: 3,
      hostingMode: 'sealed_hosting_bid',
      venueName: null,
    });
    const largeNoVenue = createEventRequestSchema.parse({
      ...eventBase,
      capacity: 500,
      hostingMode: 'no_venue',
      venueName: null,
    });

    expect(smallSealed.hostingMode).toBe('sealed_hosting_bid');
    expect(largeNoVenue.hostingMode).toBe('no_venue');
  });

  it('requires a venue only for direct venue events', () => {
    expect(
      createEventRequestSchema.safeParse({
        ...eventBase,
        hostingMode: 'direct_venue',
        venueName: null,
      }).success,
    ).toBe(false);
    expect(
      createEventRequestSchema.safeParse({
        ...eventBase,
        hostingMode: 'direct_venue',
        venueName: 'SosyoSpark Meeting Hall',
      }).success,
    ).toBe(true);
  });

  it('accepts free hosting terms without a financial field and rejects every financial amount', () => {
    expect(
      submitEventHostingOfferRequestSchema.safeParse({
        businessProfilePublicId: businessPublicId,
        participantBenefit: 'Every participant receives a hot drink.',
        reservedCapacity: 40,
      }).success,
    ).toBe(true);
    expect(
      submitEventHostingOfferRequestSchema.safeParse({
        businessProfilePublicId: businessPublicId,
        financialBidAmountKurus: null,
        participantBenefit: 'Dedicated meeting area.',
        reservedCapacity: 20,
      }).success,
    ).toBe(false);
    expect(
      submitEventHostingOfferRequestSchema.safeParse({
        businessProfilePublicId: businessPublicId,
        financialBidAmountKurus: '1000',
        participantBenefit: 'Invalid offer.',
        reservedCapacity: 20,
      }).success,
    ).toBe(false);
  });

  it('does not admit server-authoritative winner, payment, protected IDs or audit fields in writes', () => {
    expect(
      submitEventHostingOfferRequestSchema.safeParse({
        businessProfilePublicId: businessPublicId,
        financialBidAmountKurus: '1000',
        participantBenefit: 'Refreshments included.',
        reservedCapacity: 50,
        status: 'selected',
        submittedAt: now,
        paymentState: 'paid',
        assignedByUserId: userId,
      }).success,
    ).toBe(false);
    expect(
      selectEventHostRequestSchema.safeParse({
        sourceOfferPublicId: offerPublicId,
        reason: 'Best complete offer.',
        paymentState: 'paid',
        winnerBusinessProfilePublicId: businessPublicId,
      }).success,
    ).toBe(false);
    expect(
      updateEventHostingSettingsRequestSchema.safeParse({
        smallMeetingMax: 12,
        updatedByUserId: userId,
        updatedAt: now,
      }).success,
    ).toBe(false);
  });

  it('returns server-snapshotted facilities and venue identity without a financial field', () => {
    const offer = eventHostingOfferSchema.parse({
      publicId: offerPublicId,
      eventPublicId,
      businessProfilePublicId: businessPublicId,
      hostingRoundPublicId: roundPublicId,
      participantBenefit: 'First teas are complimentary.',
      reservedCapacity: 6,
      availableFacilities: {
        hasInternet: true,
        serviceType: null,
        smokingAllowed: false,
        hasKidsArea: false,
        hasAlcoholService: false,
        hasAirConditioning: true,
        hasMusic: false,
      },
      venueIdentity: {
        businessProfilePublicId: businessPublicId,
        businessPublicId: null,
        displayName: 'Cafe A',
        venueName: 'Cafe A',
        addressText: 'Public address',
        mapsUrl: null,
        provinceName: 'Antalya',
        districtName: 'Muratpaşa',
      },
      message: null,
      relevantOfferTerms: {},
      status: 'submitted',
      submittedAt: now,
      updatedAt: now,
    });

    expect(offer).not.toHaveProperty('financialBidAmountKurus');
  });

  it('keeps sealed competitor offers and aggregate bid data out of the business contract', () => {
    const baseRound = {
      publicId: roundPublicId,
      eventPublicId,
      mode: 'sealed_hosting_bid' as const,
      status: 'open' as const,
      opensAt: now,
      closesAt: '2026-08-20T12:00:00.000Z',
      minimumRegistrationCount: 25,
      minimumCapacity: 25,
      requiredFacilities: {},
      event: {
        publicId: eventPublicId,
        slug: 'public-hosting-event',
        title: 'Public hosting event',
        summary: 'Public summary',
        description: 'Public event information for eligible businesses.',
        categorySlug: 'community',
        scope: 'district' as const,
        startsAt: now,
        endsAt: '2026-08-18T14:00:00.000Z',
        expectedDurationMinutes: 120,
        province: { name: 'Antalya', slug: 'antalya' },
        district: { name: 'Muratpaşa', slug: 'muratpasa' },
        registeredParticipantCount: 6,
        capacityRequirement: 6,
        requiredFacilities: {},
      },
      createdByUserId: userId,
      createdAt: now,
      updatedAt: now,
      myOffer: null,
    };

    expect(businessEventHostingRoundSchema.safeParse(baseRound).success).toBe(true);
    expect(
      businessEventHostingRoundSchema.safeParse({
        ...baseRound,
        offers: [],
        bidCount: 4,
        minimumBidKurus: '5000',
      }).success,
    ).toBe(false);
  });

  it('requires every sealed bid term and exposes the amount only in the owner bid model', () => {
    expect(
      submitSealedHostingBidRequestSchema.safeParse({
        businessProfilePublicId: businessPublicId,
        hostingFeeOfferKurus: '12500',
        committedCapacity: 50,
        participantBenefit: 'Each participant receives one beverage.',
        facilityCommitments: ['Dedicated room', 'Wi-Fi throughout the event'],
        message: 'Optional note.',
      }).success,
    ).toBe(true);
    expect(
      submitSealedHostingBidRequestSchema.safeParse({
        businessProfilePublicId: businessPublicId,
        hostingFeeOfferKurus: '12500',
        committedCapacity: 50,
        participantBenefit: 'Each participant receives one beverage.',
        facilityCommitments: [],
      }).success,
    ).toBe(false);

    expect(
      sealedHostingBidSchema.parse({
        publicId: offerPublicId,
        eventPublicId,
        businessProfilePublicId: businessPublicId,
        hostingRoundPublicId: roundPublicId,
        hostingFeeOfferKurus: '12500',
        participantBenefit: 'Each participant receives one beverage.',
        committedCapacity: 50,
        facilityCommitments: ['Dedicated room'],
        availableFacilities: {
          hasInternet: true,
          serviceType: null,
          smokingAllowed: false,
          hasKidsArea: false,
          hasAlcoholService: false,
          hasAirConditioning: true,
          hasMusic: false,
        },
        venueIdentity: {
          businessProfilePublicId: businessPublicId,
          businessPublicId: null,
          displayName: 'Venue A',
          venueName: 'Venue A',
          addressText: null,
          mapsUrl: null,
          provinceName: 'Antalya',
          districtName: 'Muratpaşa',
        },
        message: null,
        status: 'submitted',
        submittedAt: now,
        updatedAt: now,
      }).hostingFeeOfferKurus,
    ).toBe('12500');
  });

  it('exposes configured suggestions and immutable assignment snapshots only in read models', () => {
    expect(
      eventHostingSettingsSchema.parse({
        smallMeetingMax: 9,
        hostingOffersMax: 24,
        sealedBidSuggestedMin: 25,
        sealedBidMinRegistrations: 25,
        updatedByUserId: null,
        updatedAt: now,
      }),
    ).toMatchObject({ smallMeetingMax: 9, hostingOffersMax: 24 });

    expect(
      eventHostAssignmentSchema.safeParse({
        publicId: '66666666-6666-4666-8666-666666666666',
        eventPublicId,
        businessProfilePublicId: businessPublicId,
        hostingRoundPublicId: roundPublicId,
        sourceOfferPublicId: offerPublicId,
        status: 'provisional',
        financialBidAmountKurus: '1000',
        participantBenefit: 'One beverage per participant.',
        reservedCapacity: 50,
        requiredFacilities: { hasInternet: true },
        officialVenue: {
          businessProfilePublicId: businessPublicId,
          businessPublicId: null,
          displayName: 'Example Business',
          venueName: 'Immutable Venue Name',
          addressText: 'Immutable address',
          mapsUrl: null,
          provinceName: 'Antalya',
          districtName: 'Muratpasa',
        },
        relevantOfferTerms: { menu: 'fixed' },
        paymentState: 'payment_pending',
        assignedAt: now,
        assignedByUserId: userId,
        cancellationReason: null,
        cancelledAt: null,
        cancelledByUserId: null,
        auditMetadata: { requestId: 'req-1' },
        createdAt: now,
        updatedAt: now,
      }).success,
    ).toBe(true);
  });
});
