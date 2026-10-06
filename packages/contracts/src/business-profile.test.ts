import { describe, expect, it } from 'vitest';
import {
  BUSINESS_MAX_CAPACITY_MAX,
  businessFacilitiesSchema,
  updateBusinessFacilitiesRequestSchema,
} from './business-profile.js';

const validFacilities = {
  maxCapacity: 120,
  hasInternet: true,
  serviceType: 'WAITER_SERVICE' as const,
  smokingAllowed: false,
  hasKidsArea: false,
  hasAlcoholService: false,
  hasAirConditioning: true,
  hasMusic: true,
};

describe('business facilities contracts', () => {
  it('accepts the eight product facility fields', () => {
    const parsed = updateBusinessFacilitiesRequestSchema.parse(validFacilities);
    expect(parsed.maxCapacity).toBe(120);
    expect(parsed.serviceType).toBe('WAITER_SERVICE');
  });

  it('rejects zero, negative, and unrealistic capacity', () => {
    expect(
      updateBusinessFacilitiesRequestSchema.safeParse({ ...validFacilities, maxCapacity: 0 })
        .success,
    ).toBe(false);
    expect(
      updateBusinessFacilitiesRequestSchema.safeParse({ ...validFacilities, maxCapacity: -8 })
        .success,
    ).toBe(false);
    expect(
      updateBusinessFacilitiesRequestSchema.safeParse({
        ...validFacilities,
        maxCapacity: BUSINESS_MAX_CAPACITY_MAX + 1,
      }).success,
    ).toBe(false);
  });

  it('rejects service types outside the first-version pair', () => {
    expect(
      updateBusinessFacilitiesRequestSchema.safeParse({
        ...validFacilities,
        serviceType: 'DELIVERY',
      }).success,
    ).toBe(false);
  });

  it('rejects extra facility fields', () => {
    expect(
      updateBusinessFacilitiesRequestSchema.safeParse({
        ...validFacilities,
        liveMusic: true,
      }).success,
    ).toBe(false);
  });

  it('allows other business types to omit food service and add their own facilities', () => {
    expect(
      updateBusinessFacilitiesRequestSchema.parse({
        ...validFacilities,
        serviceType: null,
        customFacilities: ['  Randevulu hizmet  ', 'Otopark'],
      }),
    ).toMatchObject({ serviceType: null, customFacilities: ['Randevulu hizmet', 'Otopark'] });
    for (const customFacilities of [
      [''],
      ['İnternet', 'internet'],
      Array.from({ length: 21 }, (_, i) => `İmkan ${i}`),
    ]) {
      expect(
        updateBusinessFacilitiesRequestSchema.safeParse({ ...validFacilities, customFacilities })
          .success,
      ).toBe(false);
    }
  });

  it('maps public facilities without raw extra catalog data', () => {
    const parsed = businessFacilitiesSchema.parse({
      declared: true,
      ...validFacilities,
    });
    expect(parsed).not.toHaveProperty('amenities');
    expect(parsed.hasInternet).toBe(true);
  });
});
