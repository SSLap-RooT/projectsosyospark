import { pharmacyListingSchema, type PharmacyListing } from '@sosyospark/contracts';

export const PHARMACY_PROVIDER = 'https://eczaneadresi.com';
export const OFFICIAL_PHARMACY_LIST =
  'https://www.turkiye.gov.tr/saglik-titck-nobetci-eczane-sorgulama';

const turkeyDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const hour = 60 * 60 * 1000;

export function pharmacyListing(payload: unknown, now = new Date()): PharmacyListing {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid pharmacy response');
  const { dataSource, ...body } = payload as Record<string, unknown> & {
    dataSource?: { fetchedAt?: unknown };
  };
  const listing = pharmacyListingSchema.parse({
    ...body,
    fetchedAt: dataSource?.fetchedAt ?? null,
  });
  const syncedAt = listing.fetchedAt ? Date.parse(listing.fetchedAt) : NaN;
  const currentTime = now.getTime();
  const today = turkeyDate.format(now);
  if (
    listing.status === 'pending' ||
    !Number.isFinite(syncedAt) ||
    syncedAt > currentTime + hour ||
    currentTime - syncedAt > 36 * hour
  ) {
    return { ...listing, status: 'pending', pharmacies: [] };
  }

  const pharmacies = listing.pharmacies
    .map((entry) =>
      entry.dutyStart && entry.dutyEnd ? entry : { ...entry, dutyStart: null, dutyEnd: null },
    )
    .filter(({ dutyStart, dutyEnd }) => {
      if (!dutyStart || !dutyEnd) return listing.date === today;
      const start = Date.parse(dutyStart);
      const end = Date.parse(dutyEnd);
      return start < end && end > currentTime && start < currentTime + 48 * hour;
    });
  return {
    ...listing,
    pharmacies,
    status:
      pharmacies.length > 0
        ? 'ok'
        : listing.status === 'official_empty' && listing.date === today
          ? 'official_empty'
          : 'pending',
  };
}
