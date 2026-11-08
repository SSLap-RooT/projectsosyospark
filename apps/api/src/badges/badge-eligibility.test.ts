import { describe, expect, it } from 'vitest';
import { isManualBadgeRequirement } from '@sosyospark/contracts';
import {
  badgeEligibility,
  dynamicBadgeRequirements,
  type BadgeFacts,
} from './badge-eligibility.js';

const empty: BadgeFacts = {
  committed: 0,
  verified: 0,
  attended: 0,
  categories: 0,
  photographed: 0,
  individualEvents: 0,
  groupEvents: 0,
  activeDays: 0,
  banned: false,
  superAdmin: false,
  provinceResponsible: false,
  districtResponsible: false,
  premium: false,
  spokesperson: false,
};

describe('member badge eligibility', () => {
  it('does not assign reliability or low trust without past commitments', () => {
    expect(badgeEligibility(empty)).toMatchObject({
      reliable_participant: false,
      low_trust: false,
    });
  });
  it('requires every commitment verified for reliability and strictly less than half for low trust', () => {
    expect(badgeEligibility({ ...empty, committed: 2, verified: 2 }).reliable_participant).toBe(
      true,
    );
    expect(badgeEligibility({ ...empty, committed: 2, verified: 1 })).toMatchObject({
      reliable_participant: false,
      low_trust: false,
    });
    expect(badgeEligibility({ ...empty, committed: 3, verified: 1 }).low_trust).toBe(true);
  });
  it('requires ten events and ninety percent photographed, without rounding up', () => {
    expect(badgeEligibility({ ...empty, attended: 9, photographed: 9 }).city_explorer).toBe(false);
    expect(badgeEligibility({ ...empty, attended: 10, photographed: 9 }).city_explorer).toBe(true);
    expect(badgeEligibility({ ...empty, attended: 11, photographed: 9 }).city_explorer).toBe(false);
    expect(badgeEligibility({ ...empty, attended: 11, photographed: 10 }).city_explorer).toBe(true);
  });
  it('requires all seven completed days, three individual events, two group events and four categories', () => {
    expect(
      badgeEligibility({
        ...empty,
        activeDays: 6,
        individualEvents: 2,
        groupEvents: 1,
        categories: 3,
      }),
    ).toMatchObject({
      daily_active_user: false,
      weekly_individual_host: false,
      weekly_group_host: false,
      event_category_explorer: false,
    });
    expect(
      badgeEligibility({
        ...empty,
        activeDays: 7,
        individualEvents: 3,
        groupEvents: 2,
        categories: 4,
      }),
    ).toMatchObject({
      daily_active_user: true,
      weekly_individual_host: true,
      weekly_group_host: true,
      event_category_explorer: true,
    });
  });
  it('koşulsuz rozeti uygunluk hesabına hiç katmaz', () => {
    // Elle verilen rozet otomatik hesaplanmamalı: `refreshBadges` yalnızca bu
    // fonksiyonun döndürdüğü türleri verir/geri alır. Türetilmiş bir `false`
    // değeri, rozetin dinamik sayılıp kullanıcıdan geri alınmasına yol açardı.
    const eligibility = badgeEligibility(empty);
    expect(Object.keys(eligibility)).not.toContain('manual_assignment');
    expect(dynamicBadgeRequirements.has('manual_assignment')).toBe(false);
    // Tür listesinin kaynağı kontratlar; iki taraf aynı değeri kullanmalı.
    const [type] = Object.keys(eligibility);
    expect(type).toBeDefined();
    expect(isManualBadgeRequirement('manual_assignment')).toBe(true);
  });
});
