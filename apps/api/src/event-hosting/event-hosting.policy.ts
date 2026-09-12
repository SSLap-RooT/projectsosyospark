export type HostingMode = 'no_venue' | 'direct_venue' | 'hosting_offers' | 'sealed_hosting_bid';

export type HostingSettings = {
  smallMeetingMax: number;
  hostingOffersMax: number;
  sealedBidSuggestedMin: number;
  sealedBidMinRegistrations: number;
};

export const HOSTING_SELECTABLE_MODES: readonly HostingMode[] = [
  'no_venue',
  'direct_venue',
  'hosting_offers',
  'sealed_hosting_bid',
];

export function recommendHostingMode(
  registeredParticipantCount: number,
  settings: HostingSettings,
): HostingMode {
  if (registeredParticipantCount >= settings.sealedBidSuggestedMin) {
    return 'sealed_hosting_bid';
  }
  if (
    registeredParticipantCount > settings.smallMeetingMax &&
    registeredParticipantCount <= settings.hostingOffersMax
  ) {
    return 'hosting_offers';
  }
  return 'direct_venue';
}

export function isMaterialHostingEventChange(
  before: {
    startsAt: Date | string;
    endsAt: Date | string;
    provinceId: string;
    districtId: string | null;
    capacity: number;
    hostingMode: HostingMode;
  },
  after: Partial<{
    startsAt: Date | string;
    endsAt: Date | string;
    provinceId: string;
    districtId: string | null;
    capacity: number;
    hostingMode: HostingMode;
  }>,
): boolean {
  return (
    (after.startsAt !== undefined && asTime(after.startsAt) !== asTime(before.startsAt)) ||
    (after.endsAt !== undefined && asTime(after.endsAt) !== asTime(before.endsAt)) ||
    (after.provinceId !== undefined && after.provinceId !== before.provinceId) ||
    (after.districtId !== undefined && after.districtId !== before.districtId) ||
    (after.capacity !== undefined && after.capacity !== before.capacity) ||
    (after.hostingMode !== undefined && after.hostingMode !== before.hostingMode)
  );
}

export function businessHostingEligibilityReasons(input: {
  profileExists: boolean;
  organizationType: string | null;
  verified: boolean;
  organizationActive: boolean;
  profileActive: boolean;
  membershipAllowed: boolean;
  membershipActive: boolean;
  userActive: boolean;
  restricted: boolean;
  locationMatches: boolean;
  maxCapacity: number | null;
  requiredCapacity: number;
  missingFacilityKeys: readonly string[];
  hasOverlappingOfficialHosting: boolean;
}): string[] {
  const reasons: string[] = [];
  if (!input.profileExists) reasons.push('BUSINESS_PROFILE_NOT_FOUND');
  if (input.profileExists && input.organizationType !== 'business') {
    reasons.push('ORGANIZATION_NOT_BUSINESS');
  }
  if (input.profileExists && !input.verified) reasons.push('BUSINESS_NOT_VERIFIED');
  if (input.profileExists && (!input.organizationActive || !input.profileActive)) {
    reasons.push('BUSINESS_NOT_ACTIVE');
  }
  if (input.profileExists && !input.membershipAllowed) {
    reasons.push('BUSINESS_MEMBERSHIP_NOT_ALLOWED');
  }
  if (input.profileExists && !input.membershipActive) {
    reasons.push('BUSINESS_MEMBERSHIP_NOT_ACTIVE');
  }
  if (input.profileExists && !input.userActive) reasons.push('BUSINESS_USER_NOT_ACTIVE');
  if (input.profileExists && input.restricted) reasons.push('BUSINESS_RESTRICTED');
  if (input.profileExists && !input.locationMatches) reasons.push('BUSINESS_LOCATION_MISMATCH');
  if (input.maxCapacity === null || input.maxCapacity < input.requiredCapacity) {
    reasons.push('BUSINESS_CAPACITY_TOO_LOW');
  }
  if (input.missingFacilityKeys.length > 0) reasons.push('BUSINESS_FACILITIES_MISSING');
  if (input.hasOverlappingOfficialHosting) reasons.push('BUSINESS_OFFICIAL_HOST_OVERLAP');
  return [...new Set(reasons)];
}

export function canSelectHostingWinner(input: {
  mode: 'hosting_offers' | 'sealed_hosting_bid';
  organizerType: 'user' | 'group' | 'platform_admin';
  groupRole: string | null;
  isAdminInScope: boolean;
  isSuperAdmin: boolean;
}): boolean {
  if (input.mode === 'sealed_hosting_bid') return input.isSuperAdmin;
  if (input.organizerType === 'group' && ['owner', 'admin'].includes(input.groupRole ?? '')) {
    return true;
  }
  return input.isAdminInScope;
}

export function sealedBidOpenDecision(input: {
  registeredParticipantCount: number;
  minimumRegistrationCount: number;
  adminOverride: boolean;
  isSuperAdmin: boolean;
  reason: string | undefined;
}): {
  allowed: boolean;
  overrideAudited: boolean;
  error:
    | 'EVENT_HOSTING_INSUFFICIENT_REGISTRATIONS'
    | 'SUPER_ADMIN_REQUIRED'
    | 'EVENT_HOSTING_OVERRIDE_REASON_REQUIRED'
    | null;
} {
  if (input.registeredParticipantCount >= input.minimumRegistrationCount) {
    return { allowed: true, overrideAudited: false, error: null };
  }
  return {
    allowed: false,
    overrideAudited: false,
    error: 'EVENT_HOSTING_INSUFFICIENT_REGISTRATIONS',
  };
}

function asTime(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}
