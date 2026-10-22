import { describe, expect, it } from 'vitest';
import {
  HOSTING_SELECTABLE_MODES,
  businessHostingEligibilityReasons,
  canSelectHostingWinner,
  isMaterialHostingEventChange,
  recommendHostingMode,
  sealedBidOpenDecision,
} from './event-hosting.policy.js';

const settings = {
  smallMeetingMax: 9,
  hostingOffersMax: 24,
  sealedBidSuggestedMin: 25,
  sealedBidMinRegistrations: 25,
};

describe('event hosting recommendations', () => {
  it('uses thresholds as a suggestion only', () => {
    expect(recommendHostingMode(2, settings)).toBe('direct_venue');
    expect(recommendHostingMode(9, settings)).toBe('direct_venue');
    expect(recommendHostingMode(10, settings)).toBe('hosting_offers');
    expect(recommendHostingMode(24, settings)).toBe('hosting_offers');
    expect(recommendHostingMode(25, settings)).toBe('sealed_hosting_bid');
  });

  it('keeps NO_VENUE selectable at every size', () => {
    for (const count of [0, 2, 9, 10, 24, 25, 10_000]) {
      expect(HOSTING_SELECTABLE_MODES).toContain('no_venue');
      expect(recommendHostingMode(count, settings)).not.toBe('no_venue');
    }
  });
});

describe('authoritative business eligibility', () => {
  const eligible = {
    profileExists: true,
    organizationType: 'business',
    verified: true,
    organizationActive: true,
    profileActive: true,
    membershipAllowed: true,
    membershipActive: true,
    userActive: true,
    restricted: false,
    locationMatches: true,
    maxCapacity: 100,
    requiredCapacity: 50,
    missingFacilityKeys: [] as string[],
    hasOverlappingOfficialHosting: false,
  };

  it('rejects insufficient capacity and missing facilities', () => {
    expect(businessHostingEligibilityReasons({ ...eligible, maxCapacity: 49 })).toContain(
      'BUSINESS_CAPACITY_TOO_LOW',
    );
    expect(
      businessHostingEligibilityReasons({ ...eligible, missingFacilityKeys: ['hasInternet'] }),
    ).toContain('BUSINESS_FACILITIES_MISSING');
  });

  it('rejects restricted businesses and overlapping official hosting', () => {
    expect(businessHostingEligibilityReasons({ ...eligible, restricted: true })).toContain(
      'BUSINESS_RESTRICTED',
    );
    expect(
      businessHostingEligibilityReasons({ ...eligible, hasOverlappingOfficialHosting: true }),
    ).toContain('BUSINESS_OFFICIAL_HOST_OVERLAP');
  });
});

describe('winner authorization', () => {
  it('allows group managers for offers and regional admins for sealed bids in their scope', () => {
    expect(
      canSelectHostingWinner({
        mode: 'hosting_offers',
        organizerType: 'group',
        groupRole: 'owner',
        isAdminInScope: false,
        isSuperAdmin: false,
      }),
    ).toBe(true);
    expect(
      canSelectHostingWinner({
        mode: 'sealed_hosting_bid',
        organizerType: 'platform_admin',
        groupRole: null,
        isAdminInScope: true,
        isSuperAdmin: false,
      }),
    ).toBe(true);
    expect(
      canSelectHostingWinner({
        mode: 'sealed_hosting_bid',
        organizerType: 'platform_admin',
        groupRole: null,
        isAdminInScope: false,
        isSuperAdmin: false,
      }),
    ).toBe(false);
    expect(
      canSelectHostingWinner({
        mode: 'sealed_hosting_bid',
        organizerType: 'group',
        groupRole: 'owner',
        isAdminInScope: false,
        isSuperAdmin: false,
      }),
    ).toBe(false);
    expect(
      canSelectHostingWinner({
        mode: 'sealed_hosting_bid',
        organizerType: 'platform_admin',
        groupRole: null,
        isAdminInScope: true,
        isSuperAdmin: true,
      }),
    ).toBe(true);
  });
});

describe('sealed bid opening threshold', () => {
  it('rejects insufficient registrations without override', () => {
    expect(
      sealedBidOpenDecision({
        registeredParticipantCount: 24,
        minimumRegistrationCount: 25,
        adminOverride: false,
        isSuperAdmin: false,
        reason: undefined,
      }),
    ).toMatchObject({
      allowed: false,
      overrideAudited: false,
      error: 'EVENT_HOSTING_INSUFFICIENT_REGISTRATIONS',
    });
  });

  it('does not allow a super admin to bypass the hard participant threshold', () => {
    expect(
      sealedBidOpenDecision({
        registeredParticipantCount: 10,
        minimumRegistrationCount: 25,
        adminOverride: true,
        isSuperAdmin: true,
        reason: 'City-wide pilot approved by operations.',
      }),
    ).toEqual({
      allowed: false,
      overrideAudited: false,
      error: 'EVENT_HOSTING_INSUFFICIENT_REGISTRATIONS',
    });
  });
});

describe('material hosting changes', () => {
  const event = {
    startsAt: '2026-09-01T10:00:00.000Z',
    endsAt: '2026-09-01T12:00:00.000Z',
    provinceId: 'province-1',
    districtId: 'district-1',
    capacity: 30,
    hostingMode: 'hosting_offers' as const,
  };

  it('detects hosting material fields and ignores participant-count changes', () => {
    expect(isMaterialHostingEventChange(event, { capacity: 40 })).toBe(true);
    expect(isMaterialHostingEventChange(event, { hostingMode: 'sealed_hosting_bid' })).toBe(true);
    expect(isMaterialHostingEventChange(event, {})).toBe(false);
  });
});
