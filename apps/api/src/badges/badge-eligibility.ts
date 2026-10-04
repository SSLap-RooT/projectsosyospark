import type { BadgeRequirementType } from '@sosyospark/contracts';

export const dynamicBadgeRequirements = new Set<BadgeRequirementType>([
  'reliable_participant',
  'weekly_individual_host',
  'daily_active_user',
  'platform_super_admin',
  'weekly_group_host',
  'low_trust',
  'province_responsible',
  'district_responsible',
  'active_premium',
  'group_spokesperson',
]);

export interface BadgeFacts {
  committed: number;
  verified: number;
  attended: number;
  categories: number;
  photographed: number;
  individualEvents: number;
  groupEvents: number;
  activeDays: number;
  banned: boolean;
  superAdmin: boolean;
  provinceResponsible: boolean;
  districtResponsible: boolean;
  premium: boolean;
  spokesperson: boolean;
}

export function badgeEligibility(f: BadgeFacts): Partial<Record<BadgeRequirementType, boolean>> {
  return {
    previously_banned: f.banned,
    reliable_participant: f.committed > 0 && f.verified === f.committed,
    weekly_individual_host: f.individualEvents >= 3,
    event_category_explorer: f.categories >= 4,
    daily_active_user: f.activeDays === 7,
    platform_super_admin: f.superAdmin,
    weekly_group_host: f.groupEvents >= 2,
    low_trust: f.committed > 0 && f.verified * 2 < f.committed,
    province_responsible: f.provinceResponsible,
    district_responsible: f.districtResponsible,
    active_premium: f.premium,
    city_explorer: f.attended >= 10 && f.photographed * 10 >= f.attended * 9,
    group_spokesperson: f.spokesperson,
  };
}
