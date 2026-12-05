import { describe, expect, it } from 'vitest';
import { pharmacyListing } from './pharmacy-data';

const now = new Date('2026-12-05T00:30:00+03:00');
const pharmacy = {
  id: 1,
  name: 'Merkez Eczanesi',
  address: 'Merkez Mahallesi No. 12',
  district: 'Merkez',
  phone: '0358 212 00 00',
  phoneE164: '+903582120000',
  dutyStart: '2026-12-04T18:00:00+03:00',
  dutyEnd: '2026-12-05T08:00:00+03:00',
};
const payload = {
  date: '2026-12-04',
  status: 'ok',
  truncated: false,
  dataSource: { fetchedAt: '2026-12-04T14:00:00Z' },
  pharmacies: [pharmacy],
};

describe('duty pharmacy lists', () => {
  it('keeps ongoing overnight shifts and drops expired or date-only entries from yesterday', () => {
    const listing = pharmacyListing(
      {
        ...payload,
        pharmacies: [
          pharmacy,
          { ...pharmacy, id: 2, dutyEnd: '2026-12-04T23:59:00+03:00' },
          { ...pharmacy, id: 3, dutyStart: null, dutyEnd: null },
        ],
      },
      now,
    );
    expect(listing.pharmacies).toEqual([pharmacy]);
  });

  it('withholds old provider data even when the response claims the shift is current', () => {
    const listing = pharmacyListing(
      {
        ...payload,
        dataSource: { fetchedAt: '2026-12-02T14:00:00Z' },
      },
      now,
    );
    expect(listing.status).toBe('pending');
    expect(listing.pharmacies).toHaveLength(0);
  });

  it('distinguishes confirmed empty data from a list that has not been published', () => {
    const empty = { ...payload, date: '2026-12-05', pharmacies: [], status: 'official_empty' };
    expect(pharmacyListing(empty, now).status).toBe('official_empty');
    expect(pharmacyListing({ ...empty, date: '2026-12-04' }, now).status).toBe('pending');
  });
});
