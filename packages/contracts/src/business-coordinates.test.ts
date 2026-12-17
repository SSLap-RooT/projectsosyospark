import { describe, it, expect } from 'vitest';
import { parseBusinessCoordinates, businessPointSchema } from './live-map.js';
import { registerBusinessRequestSchema } from './auth.js';
import { createOrganizationRequestSchema } from './organizations.js';
describe('business coordinates', () => {
  it('preserves precision when pasting Google Maps coordinates', () => {
    expect(parseBusinessCoordinates(' 40.651099552001, 35.81629872977837 ')).toEqual({
      latitude: 40.651099552001,
      longitude: 35.81629872977837,
    });
  });
  it.each([
    '',
    '40.7',
    '40,5,35,7',
    '40, 35, 21',
    '40.6, 55',
    '40, NaN',
    '40.66, 35.7ad',
    'https://maps.google.com/',
  ])('rejects %s', (text) => expect(parseBusinessCoordinates(text)).toBeNull());
  it('requires confirmation for new business accounts and organizations only', () => {
    expect(
      businessPointSchema.safeParse({ latitude: 40, longitude: 35, confirmed: false }).success,
    ).toBe(false);
    expect(registerBusinessRequestSchema.pick({ mapLocation: true }).safeParse({}).success).toBe(
      false,
    );
    const fields = {
      legalName: 'Test',
      displayName: 'Test',
      provinceId: 'e56866c0-81a6-45e7-ab62-855fd9b48ae2',
      districtId: '2055f289-6b69-415e-81cf-f599c70352c5',
    };
    expect(createOrganizationRequestSchema.safeParse({ ...fields, type: 'business' }).success).toBe(
      false,
    );
    expect(
      createOrganizationRequestSchema.safeParse({ ...fields, type: 'institution' }).success,
    ).toBe(true);
  });
});
