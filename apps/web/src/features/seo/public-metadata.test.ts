import { describe, expect, it } from 'vitest';
import { buildDistrictMetadata } from './public-metadata';

const counts = { events: 1, groups: 2, organizations: 3, campaigns: 4 };

describe('district hub metadata', () => {
  it('names the district and its province in the title', () => {
    const metadata = buildDistrictMetadata({
      locale: 'tr',
      provinceSlug: 'mersin',
      provinceName: 'Mersin',
      slug: 'akdeniz',
      name: 'Akdeniz',
      counts,
    });
    expect(metadata.title).toBe('Akdeniz, Mersin etkinlik, topluluk ve işletmeler');
    expect(String(metadata.description)).toContain('1 etkinlik');
    expect(String(metadata.description).length).toBeLessThanOrEqual(160);
  });

  it('canonicalises to the district URL nested under its province', () => {
    const metadata = buildDistrictMetadata({
      locale: 'tr',
      provinceSlug: 'mersin',
      provinceName: 'Mersin',
      slug: 'akdeniz',
      name: 'Akdeniz',
      counts,
    });
    expect(metadata.alternates?.canonical).toBe('/sehir/mersin/akdeniz');
  });

  it('gives every locale its own canonical and the same alternate set', () => {
    for (const [locale, canonical] of [
      ['tr', '/sehir/mersin/akdeniz'],
      ['en', '/en/city/mersin/akdeniz'],
      ['de', '/de/stadt/mersin/akdeniz'],
    ] as const) {
      const metadata = buildDistrictMetadata({
        locale,
        provinceSlug: 'mersin',
        provinceName: 'Mersin',
        slug: 'akdeniz',
        name: 'Akdeniz',
        counts,
      });
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.alternates?.languages).toEqual({
        tr: '/sehir/mersin/akdeniz',
        en: '/en/city/mersin/akdeniz',
        de: '/de/stadt/mersin/akdeniz',
        'x-default': '/sehir/mersin/akdeniz',
      });
    }
  });
});
