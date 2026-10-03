import type { Locale } from '../locale';

export const amenityLabels: Record<string, Record<Locale, string>> = {
  wheelchair_access: { tr: 'Engelli erişimi', en: 'Wheelchair access', de: 'Barrierefreiheit' },
  parking: { tr: 'Otopark', en: 'Parking', de: 'Parkplatz' },
  wifi: { tr: 'Wi-Fi', en: 'Wi-Fi', de: 'WLAN' },
  outdoor_seating: { tr: 'Açık alan', en: 'Outdoor seating', de: 'Außenbereich' },
  takeaway: { tr: 'Paket servis', en: 'Takeaway', de: 'Zum Mitnehmen' },
  kids_area: { tr: 'Çocuk alanı', en: 'Kids area', de: 'Kinderbereich' },
  reservation: { tr: 'Rezervasyon', en: 'Reservations', de: 'Reservierung' },
  live_music: { tr: 'Canlı müzik', en: 'Live music', de: 'Live-Musik' },
  pet_friendly: { tr: 'Evcil hayvan dostu', en: 'Pet friendly', de: 'Haustierfreundlich' },
};

export function amenityLabel(slug: string, locale: Locale) {
  return amenityLabels[slug]?.[locale] ?? slug.replace(/[-_]/g, ' ');
}
