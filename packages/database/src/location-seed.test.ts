import { describe, expect, it } from 'vitest';
import { TURKIYE_LOCATION_SEED } from './location-seed.js';
import { slugifyLocationName } from './slug.js';

describe('Turkiye location seed', () => {
  it('contains every province and district without duplicate codes or slugs', () => {
    const provinceCodes = new Set<number>();
    const provinceSlugs = new Set<string>();
    const districtCodes = new Set<number>();

    for (const province of TURKIYE_LOCATION_SEED) {
      provinceCodes.add(province.code);
      provinceSlugs.add(province.slug);
      const districtSlugs = new Set<string>();

      for (const district of province.districts) {
        districtCodes.add(district.code);
        districtSlugs.add(district.slug);
        expect(district.slug).toBe(slugifyLocationName(district.name));
      }

      expect(districtSlugs.size).toBe(province.districts.length);
      expect(province.slug).toBe(slugifyLocationName(province.name));
    }

    expect(TURKIYE_LOCATION_SEED).toHaveLength(81);
    expect(provinceCodes.size).toBe(81);
    expect(provinceSlugs.size).toBe(81);
    expect(districtCodes.size).toBe(973);
  });

  it('keeps Turkish names and deterministic URL-safe slugs', () => {
    const antalya = TURKIYE_LOCATION_SEED.find((province) => province.name === 'Antalya');
    const muratpasa = antalya?.districts.find((district) => district.name === 'Muratpaşa');

    expect(antalya?.slug).toBe('antalya');
    expect(muratpasa?.slug).toBe('muratpasa');
    expect(slugifyLocationName('Döşemealtı')).toBe('dosemealti');
    expect(slugifyLocationName('İzmir')).toBe('izmir');
  });
});
