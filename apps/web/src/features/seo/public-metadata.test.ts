import { describe, expect, it } from 'vitest';
import {
  buildDistrictMetadata,
  buildHomeMetadata,
  buildListMetadata,
  discountFromBenefitText,
  offerJsonLd,
} from './public-metadata';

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

describe('homepage metadata', () => {
  // /en and /de are real homepages now, so each language needs its own
  // canonical and the full alternate set — otherwise the three homes compete
  // as duplicates and the new routes are invisible to a crawler.
  it('canonicalises each language to its own homepage', () => {
    for (const [locale, canonical] of [
      ['tr', '/'],
      ['en', '/en'],
      ['de', '/de'],
    ] as const) {
      const metadata = buildHomeMetadata({ locale, title: 'T', description: 'D' });
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.alternates?.languages).toEqual({
        tr: '/',
        en: '/en',
        de: '/de',
        'x-default': '/',
      });
    }
  });

  it('declares the matching Open Graph locale', () => {
    expect(
      buildHomeMetadata({ locale: 'de', title: 'T', description: 'D' }).openGraph,
    ).toMatchObject({
      locale: 'de_DE',
      url: '/de',
    });
  });
});

describe('list hub metadata', () => {
  // The German campaign hub lives at /de/kampagnen; the detail-page route map
  // already used that slug, so a hub canonical pointing at /de/kampanyalar sent
  // crawlers to a 404.
  it('canonicalises every campaign locale to its real route', () => {
    for (const [locale, canonical] of [
      ['tr', '/kampanyalar'],
      ['en', '/en/campaigns'],
      ['de', '/de/kampagnen'],
    ] as const) {
      const metadata = buildListMetadata({
        kind: 'campaigns',
        locale,
        title: 'Kampanyalar',
        description: 'Yakınındaki işletmelerin kampanyaları.',
      });
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.alternates?.languages?.de).toBe('/de/kampagnen');
    }
  });

  it('keeps the other three hubs on their real German routes', () => {
    const dePaths = {
      events: '/de/veranstaltungen',
      groups: '/de/gruppen',
      organizations: '/de/organisationen',
      campaigns: '/de/kampagnen',
    } as const;
    for (const [kind, expected] of Object.entries(dePaths)) {
      const metadata = buildListMetadata({
        kind: kind as keyof typeof dePaths,
        locale: 'de',
        title: 'Titel',
        description: 'Beschreibung',
      });
      expect(metadata.alternates?.canonical).toBe(expected);
    }
  });
});

describe('offer structured data', () => {
  const base = {
    origin: 'https://sosyospark.com',
    locale: 'tr' as const,
    publicId: '11111111-1111-4111-8111-111111111111',
    title: 'Kahve indirimi',
    description: 'Açıklama',
    organizationName: 'Kahveci',
    image: null,
  };
  const live = {
    ...base,
    benefitText: 'İkinci kahvede %30 indirim',
    status: 'active',
    endsAt: '2027-01-31T00:00:00.000Z',
    now: new Date('2026-11-05T00:00:00.000Z'),
  };

  it('carries the real end date as validThrough', () => {
    expect(offerJsonLd(live)).toMatchObject({ validThrough: '2027-01-31T00:00:00.000Z' });
  });

  it('marks a live, unexpired campaign available', () => {
    expect(offerJsonLd(live).availability).toBe('https://schema.org/InStock');
  });

  it('never calls an expired or non-active campaign available', () => {
    expect(offerJsonLd({ ...live, status: 'expired' }).availability).toBe(
      'https://schema.org/SoldOut',
    );
    expect(offerJsonLd({ ...live, endsAt: '2026-01-01T00:00:00.000Z' }).availability).toBe(
      'https://schema.org/SoldOut',
    );
  });

  it('repeats only the discount the benefit text states', () => {
    expect(offerJsonLd(live).discount).toEqual({
      '@type': 'QuantitativeValue',
      value: 30,
      unitText: 'percent',
    });
  });

  it('keeps no discount field when the text states none, and invents no price', () => {
    const none = offerJsonLd({ ...live, benefitText: 'Sadece üyeler için geçerli' });
    expect(none.discount).toBeUndefined();
    expect(none.price).toBeUndefined();
    expect(none.priceCurrency).toBeUndefined();
  });
});

describe('discountFromBenefitText', () => {
  it('parses the percentages operators actually write', () => {
    expect(discountFromBenefitText('İkinci kahvede %30 indirim')).toBe(30);
    expect(discountFromBenefitText('%12,5 indirim')).toBe(12.5);
    expect(discountFromBenefitText('Bakım paketinde %20 indirim')).toBe(20);
  });

  it('returns null where there is no usable figure', () => {
    expect(discountFromBenefitText('Üyelere özel avantaj')).toBeNull();
    expect(discountFromBenefitText('puan %0 indirim')).toBeNull();
    expect(discountFromBenefitText('%400 indirim')).toBeNull();
  });
});
