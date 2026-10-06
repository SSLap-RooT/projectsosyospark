import type { BusinessFacilities, BusinessServiceType } from '@sosyospark/contracts';
import type { Locale } from '../locale';

export const BUSINESS_FACILITY_BOOLEAN_KEYS = [
  'hasInternet',
  'smokingAllowed',
  'hasKidsArea',
  'hasAlcoholService',
  'hasAirConditioning',
  'hasMusic',
] as const;

export type BusinessFacilityBooleanKey = (typeof BUSINESS_FACILITY_BOOLEAN_KEYS)[number];

type FacilityCopy = {
  title: string;
  lead: string;
  save: string;
  loadError: string;
  saveError: string;
  empty: string;
  capacity: string;
  capacityPublic: string;
  capacityHelp: string;
  capacityUnit: string;
  unspecified: string;
  serviceType: string;
  servicePublic: string;
  otherFeatures: string;
  present: string;
  absent: string;
  service: Record<BusinessServiceType, string>;
  fields: Record<
    BusinessFacilityBooleanKey,
    { label: string; on: string; off: string; publicLabel: string }
  >;
};

export const businessFacilitiesCopy: Record<Locale, FacilityCopy> = {
  tr: {
    title: 'İşletme İmkanları',
    lead: 'İşletmenize uygun imkanları seçin veya kendiniz ekleyin. Yalnızca seçtikleriniz herkese açık sayfanızda görünür.',
    save: 'Değişiklikleri Kaydet',
    loadError: 'İmkanlar yüklenemedi.',
    saveError: 'İmkanlar kaydedilemedi.',
    empty: 'Bu işletme henüz imkan belirtmedi.',
    capacity: 'Maksimum Kapasite',
    capacityPublic: 'Kapasite',
    capacityHelp:
      'Masa sayısını değil, aynı anda ağırlayabileceğiniz maksimum kişi sayısını girin.',
    capacityUnit: 'kişi',
    unspecified: 'Belirtilmedi',
    serviceType: 'Yeme içme servisi (isteğe bağlı)',
    servicePublic: 'Servis',
    otherFeatures: 'Hazır imkanlar',
    present: 'Var',
    absent: 'Yok',
    service: {
      SELF_SERVICE: 'Self Servis',
      WAITER_SERVICE: 'Garson Servisi',
    },
    fields: {
      hasInternet: {
        label: 'Ücretsiz internet',
        on: 'Ücretsiz internet',
        off: 'İnternet yok',
        publicLabel: 'Ücretsiz internet',
      },
      smokingAllowed: {
        label: 'Sigara içilebilir',
        on: 'Sigara içilebilir',
        off: 'Sigara içilemez',
        publicLabel: 'Sigara içilebilir alan',
      },
      hasKidsArea: {
        label: 'Çocuk alanı',
        on: 'Çocuk alanı var',
        off: 'Çocuk alanı yok',
        publicLabel: 'Çocuk Alanı',
      },
      hasAlcoholService: {
        label: 'Alkol servisi',
        on: 'Alkol servisi var',
        off: 'Alkol servisi yok',
        publicLabel: 'Alkol Servisi',
      },
      hasAirConditioning: {
        label: 'Klima',
        on: 'Klima var',
        off: 'Klima yok',
        publicLabel: 'Klima',
      },
      hasMusic: {
        label: 'Müzik',
        on: 'Müzik var',
        off: 'Müzik yok',
        publicLabel: 'Müzik',
      },
    },
  },
  en: {
    title: 'Business Facilities',
    lead: 'Select suitable facilities or add your own. Only selected facilities appear on your public page.',
    save: 'Save changes',
    loadError: 'Facilities could not be loaded.',
    saveError: 'Facilities could not be saved.',
    empty: 'This business has not listed facilities yet.',
    capacity: 'Maximum Capacity',
    capacityPublic: 'Capacity',
    capacityHelp: 'Enter the maximum number of people you can host at once, not the table count.',
    capacityUnit: 'people',
    unspecified: 'Not specified',
    serviceType: 'Food service (optional)',
    servicePublic: 'Service',
    otherFeatures: 'Other features',
    present: 'Yes',
    absent: 'No',
    service: {
      SELF_SERVICE: 'Self Service',
      WAITER_SERVICE: 'Waiter Service',
    },
    fields: {
      hasInternet: {
        label: 'Free internet',
        on: 'Free internet',
        off: 'No internet',
        publicLabel: 'Free internet',
      },
      smokingAllowed: {
        label: 'Smoking allowed',
        on: 'Smoking allowed',
        off: 'No smoking',
        publicLabel: 'Smoking area',
      },
      hasKidsArea: {
        label: 'Kids area',
        on: 'Kids area available',
        off: 'No kids area',
        publicLabel: 'Kids Area',
      },
      hasAlcoholService: {
        label: 'Alcohol service',
        on: 'Alcohol served',
        off: 'No alcohol service',
        publicLabel: 'Alcohol Service',
      },
      hasAirConditioning: {
        label: 'Air conditioning',
        on: 'Air conditioning available',
        off: 'No air conditioning',
        publicLabel: 'Air Conditioning',
      },
      hasMusic: {
        label: 'Music',
        on: 'Music available',
        off: 'No music',
        publicLabel: 'Music',
      },
    },
  },
  de: {
    title: 'Ausstattung',
    lead: 'Passende Ausstattung wählen oder eigene Angaben ergänzen. Nur ausgewählte Merkmale werden öffentlich angezeigt.',
    save: 'Änderungen speichern',
    loadError: 'Ausstattung konnte nicht geladen werden.',
    saveError: 'Ausstattung konnte nicht gespeichert werden.',
    empty: 'Dieses Unternehmen hat noch keine Ausstattung angegeben.',
    capacity: 'Maximale Kapazität',
    capacityPublic: 'Kapazität',
    capacityHelp: 'Gib die maximale Personenzahl an, nicht die Tischanzahl.',
    capacityUnit: 'Personen',
    unspecified: 'Nicht angegeben',
    serviceType: 'Gastronomieservice (optional)',
    servicePublic: 'Service',
    otherFeatures: 'Weitere Merkmale',
    present: 'Ja',
    absent: 'Nein',
    service: {
      SELF_SERVICE: 'Selbstbedienung',
      WAITER_SERVICE: 'Bedienung',
    },
    fields: {
      hasInternet: {
        label: 'Kostenloses Internet',
        on: 'Kostenloses Internet',
        off: 'Kein Internet',
        publicLabel: 'Kostenloses Internet',
      },
      smokingAllowed: {
        label: 'Rauchen erlaubt',
        on: 'Rauchen erlaubt',
        off: 'Rauchen nicht erlaubt',
        publicLabel: 'Raucherbereich',
      },
      hasKidsArea: {
        label: 'Kinderbereich',
        on: 'Kinderbereich vorhanden',
        off: 'Kein Kinderbereich',
        publicLabel: 'Kinderbereich',
      },
      hasAlcoholService: {
        label: 'Alkoholausschank',
        on: 'Alkoholausschank vorhanden',
        off: 'Kein Alkoholausschank',
        publicLabel: 'Alkoholausschank',
      },
      hasAirConditioning: {
        label: 'Klimaanlage',
        on: 'Klimaanlage vorhanden',
        off: 'Keine Klimaanlage',
        publicLabel: 'Klimaanlage',
      },
      hasMusic: {
        label: 'Musik',
        on: 'Musik vorhanden',
        off: 'Keine Musik',
        publicLabel: 'Musik',
      },
    },
  },
};

export function publicBooleanValue(locale: Locale, value: boolean) {
  const t = businessFacilitiesCopy[locale];
  return value ? t.present : t.absent;
}

export function publicSmokingValue(locale: Locale, value: boolean) {
  if (locale === 'tr') return value ? 'İçilebilir' : 'İçilemez';
  if (locale === 'de') return value ? 'Erlaubt' : 'Nicht erlaubt';
  return value ? 'Allowed' : 'Not allowed';
}

export function emptyFacilities(): BusinessFacilities {
  return {
    declared: false,
    maxCapacity: null,
    hasInternet: false,
    serviceType: null,
    smokingAllowed: false,
    hasKidsArea: false,
    hasAlcoholService: false,
    hasAirConditioning: false,
    hasMusic: false,
    customFacilities: [],
  };
}
