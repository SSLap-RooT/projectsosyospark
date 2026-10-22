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

/** Shared by both hosting APIs; winner selection deliberately skips the submission window. */
export function hostingSubmissionProblem(
  input: {
    eventStatus: string;
    approvalStatus: string;
    status: string;
    opensAt: Date | string;
    closesAt: Date | string;
  },
  now = new Date(),
): { code: string; message: string } | null {
  if (input.eventStatus !== 'published')
    return {
      code: 'EVENT_HOSTING_EVENT_NOT_PUBLISHED',
      message:
        'Etkinlik henüz onaylanıp yayımlanmadı veya yayından kaldırıldı. Etkinlik yayımlanmadan teklif kabul edilmez.',
    };
  if (input.approvalStatus !== 'approved')
    return {
      code:
        input.approvalStatus === 'changes_requested'
          ? 'EVENT_HOSTING_CHANGES_REQUESTED'
          : input.approvalStatus === 'rejected'
            ? 'EVENT_HOSTING_REJECTED'
            : 'EVENT_HOSTING_APPROVAL_REQUIRED',
      message:
        input.approvalStatus === 'changes_requested'
          ? 'Yönetim bu teklif süreci için düzeltme istedi. Düzenleyici düzeltmeleri gönderip yeniden onay almalıdır.'
          : input.approvalStatus === 'rejected'
            ? 'Bu teklif süreci yönetim tarafından reddedildi.'
            : 'İhale veya ev sahipliği teklif süreci ayrıca yönetici onayı bekliyor. Etkinlik onayı tek başına teklif vermeyi açmaz.',
    };
  if (now >= new Date(input.closesAt))
    return {
      code: 'EVENT_HOSTING_WINDOW_ENDED',
      message:
        'Teklif verme süresi sona erdi. Yeni teklif gönderilemez veya mevcut teklif güncellenemez.',
    };
  if (input.status !== 'open')
    return {
      code: 'EVENT_HOSTING_ROUND_NOT_OPEN',
      message:
        'Teklif süreci şu anda kapalı. Onaydan sonra düzenleyici veya yönetici süreci açmalıdır.',
    };
  if (now < new Date(input.opensAt))
    return {
      code: 'EVENT_HOSTING_WINDOW_NOT_STARTED',
      message:
        'Teklif verme süresi henüz başlamadı. Belirtilen teklif başlangıç tarih ve saatinde teklif verebilirsiniz.',
    };
  return null;
}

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
  if (input.mode === 'sealed_hosting_bid') return input.isAdminInScope;
  if (
    input.organizerType === 'group' &&
    ['owner', 'admin', 'group_representative'].includes(input.groupRole ?? '')
  ) {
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
