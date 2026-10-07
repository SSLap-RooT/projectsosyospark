'use client';

import { eventLocalDay, type EventVenue } from '@sosyospark/contracts';
import { useEffect, useId, useState } from 'react';
import type { Locale } from '../locale';
import { searchEventVenues } from './events-api';

export const memberEventCopy = {
  tr: {
    day: 'Gün',
    days: ['Bugün', 'Yarın', 'Ertesi gün'],
    time: 'Başlangıç saati',
    duration: 'Süre (dakika)',
    scheduleHint:
      'Saatler Türkiye saatidir. Bitiş, seçtiğin süreye göre hesaplanır; kayıt etkinlik başladığında kapanır.',
    instantHint: 'Bu süre etkinliği oluşturduğun anda başlar. Onay beklerken de süre ilerler.',
    capacity: 'Bu etkinlikte en fazla 4 kişilik kontenjan seçebilirsin.',
    dateRange: 'Bugün, yarın veya ertesi gün için gelecekte bir başlangıç saati seç.',
    locked:
      'Bir işletme teklif verdiği veya ev sahibi olarak atandığı için tarih ve kontenjan artık değiştirilemez.',
    participantLimit: 'Kontenjan, kayıtlı katılımcı sayısından az olamaz.',
    defaultCover: 'Etkinliğin kapağı olarak varsayılan görsel kullanılır.',
    optionalCover: 'Kapak isteğe bağlıdır. Görsel yüklemezsen varsayılan kapak kullanılır.',
    coverFailed:
      'Etkinlik oluşturuldu ancak kapak yüklenemedi. Varsayılan kapak kullanılıyor; yönetim ekranından tekrar deneyebilirsin.',
    venue: 'Mekân',
    address: 'Adres',
    venueHint: 'En az 2 harf yaz. Kayıtlı bir mekânı seçebilir veya adını kendin yazabilirsin.',
    searching: 'Mekânlar aranıyor…',
    noVenues: 'Eşleşen kayıtlı mekân yok. Yazdığın adla devam edebilirsin.',
    searchFailed: 'Mekânlar şu an aranamadı. Mekân ve adresi kendin yazabilirsin.',
    results: 'Kayıtlı mekânlar',
  },
  en: {
    day: 'Day',
    days: ['Today', 'Tomorrow', 'Day after tomorrow'],
    time: 'Start time',
    duration: 'Duration (minutes)',
    scheduleHint:
      'Times are in Turkey time. The end is calculated from the duration; registration closes at the start.',
    instantHint:
      'The timer starts as soon as you create the meetup, including time spent awaiting approval.',
    capacity: 'This event can have a maximum capacity of 4.',
    dateRange: 'Choose a future start time today, tomorrow or the day after tomorrow.',
    locked:
      'A business has submitted an offer or been assigned as host, so the schedule and capacity can no longer be changed.',
    participantLimit: 'Capacity cannot be lower than the number of registered participants.',
    defaultCover: 'The default image is used as the event cover.',
    optionalCover: 'A cover is optional. The default cover is used if you do not upload an image.',
    coverFailed:
      'The event was created but the cover upload failed. The default cover is in use; you can retry from event management.',
    venue: 'Venue',
    address: 'Address',
    venueHint: 'Type at least 2 characters. Select a registered venue or enter a name yourself.',
    searching: 'Searching venues…',
    noVenues: 'No registered venue matches. You can continue with the name you entered.',
    searchFailed: 'Venues could not be searched. You can enter the venue and address yourself.',
    results: 'Registered venues',
  },
  de: {
    day: 'Tag',
    days: ['Heute', 'Morgen', 'Übermorgen'],
    time: 'Beginn',
    duration: 'Dauer (Minuten)',
    scheduleHint:
      'Alle Zeiten gelten für die Türkei. Das Ende wird aus der Dauer berechnet; die Anmeldung endet bei Beginn.',
    instantHint:
      'Die Dauer beginnt direkt beim Erstellen des Treffens, auch während der Freigabeprüfung.',
    capacity: 'Diese Veranstaltung kann höchstens 4 Plätze haben.',
    dateRange: 'Wähle einen zukünftigen Beginn heute, morgen oder übermorgen.',
    locked:
      'Ein Unternehmen hat ein Angebot eingereicht oder wurde als Gastgeber zugewiesen. Zeit und Kapazität sind gesperrt.',
    participantLimit: 'Die Kapazität darf nicht unter der Zahl der angemeldeten Teilnehmer liegen.',
    defaultCover: 'Das Standardbild wird als Titelbild verwendet.',
    optionalCover: 'Ein Titelbild ist optional. Ohne Upload wird das Standardbild verwendet.',
    coverFailed:
      'Die Veranstaltung wurde erstellt, aber das Titelbild konnte nicht hochgeladen werden. Das Standardbild wird verwendet; versuche es erneut in der Verwaltung.',
    venue: 'Veranstaltungsort',
    address: 'Adresse',
    venueHint:
      'Gib mindestens 2 Zeichen ein. Wähle einen registrierten Ort oder trage einen eigenen Namen ein.',
    searching: 'Orte werden gesucht…',
    noVenues: 'Kein passender registrierter Ort. Du kannst den eingegebenen Namen verwenden.',
    searchFailed:
      'Die Suche ist derzeit nicht verfügbar. Du kannst Ort und Adresse selbst eingeben.',
    results: 'Registrierte Orte',
  },
} as const;

export function memberSchedule(form: FormData) {
  const startsAt = new Date(
    `${String(form.get('memberDay'))}T${String(form.get('memberTime'))}:00+03:00`,
  ).toISOString();
  return {
    startsAt,
    endsAt: new Date(
      new Date(startsAt).getTime() + Number(form.get('memberDuration')) * 60_000,
    ).toISOString(),
    registrationDeadline: startsAt,
  };
}

export function SimpleEventSchedule({
  locale,
  startsAt,
  endsAt,
}: {
  locale: Locale;
  startsAt?: string;
  endsAt?: string;
}) {
  const t = memberEventCopy[locale];
  const today = eventLocalDay();
  const days = [0, 1, 2].map((offset) =>
    eventLocalDay(new Date(new Date(`${today}T12:00:00+03:00`).getTime() + offset * 86400000)),
  );
  const time = startsAt
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(startsAt))
    : '';
  const initialDay = startsAt ? eventLocalDay(new Date(startsAt)) : today;
  return (
    <>
      <div className="ss-form__grid">
        <label className="ss-label">
          {t.day}
          <select
            name="memberDay"
            defaultValue={days.includes(initialDay) ? initialDay : today}
            required
          >
            {days.map((day, i) => (
              <option value={day} key={day}>
                {t.days[i]}
              </option>
            ))}
          </select>
        </label>
        <label className="ss-label">
          {t.time}
          <input name="memberTime" type="time" defaultValue={time} required />
        </label>
        <label className="ss-label">
          {t.duration}
          <input
            name="memberDuration"
            type="number"
            min={1}
            step={1}
            defaultValue={
              startsAt && endsAt
                ? Math.max(
                    1,
                    Math.round(
                      (new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60_000,
                    ),
                  )
                : 60
            }
            required
          />
        </label>
      </div>
      <p className="ss-label__hint">{t.scheduleHint}</p>
    </>
  );
}

export function EventVenueFields({
  locale,
  initialVenue = '',
  initialAddress = '',
  search = true,
}: {
  locale: Locale;
  initialVenue?: string;
  initialAddress?: string;
  search?: boolean;
}) {
  const t = memberEventCopy[locale];
  const id = useId();
  const [venue, setVenue] = useState(initialVenue);
  const [address, setAddress] = useState(initialAddress);
  const [results, setResults] = useState<EventVenue[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [selected, setSelected] = useState(initialVenue);
  useEffect(() => {
    if (!search || venue.trim().length < 2 || venue === selected) {
      setResults([]);
      setState('idle');
      return;
    }
    const controller = new AbortController();
    setResults([]);
    setState('loading');
    const timer = window.setTimeout(() => {
      void searchEventVenues(venue.trim(), controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setResults(items);
            setState('done');
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setState('error');
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [venue, search, selected]);
  return (
    <>
      <label className="ss-label">
        {t.venue}
        <input
          name="venueName"
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
          required
          minLength={2}
          maxLength={160}
          autoComplete="off"
          aria-describedby={search ? `${id}-hint` : undefined}
        />
      </label>
      {search ? (
        <>
          <p id={`${id}-hint`} className="ss-label__hint">
            {t.venueHint}
          </p>
          <p role="status" className="ss-label__hint">
            {state === 'loading'
              ? t.searching
              : state === 'error'
                ? t.searchFailed
                : state === 'done' && results.length === 0
                  ? t.noVenues
                  : ''}
          </p>
          {results.length ? (
            <ul aria-label={t.results} style={{ listStyle: 'none', padding: 0 }}>
              {results.map((item) => (
                <li key={item.publicId}>
                  <button
                    type="button"
                    className="ss-button ss-button--secondary"
                    style={{ minHeight: 44, width: '100%', textAlign: 'start', marginBottom: 4 }}
                    onClick={() => {
                      setSelected(item.displayName);
                      setVenue(item.displayName);
                      setAddress(item.addressText ?? '');
                      setResults([]);
                      setState('idle');
                    }}
                  >
                    <span>
                      {item.displayName} · {item.districtName}
                      {item.addressText ? (
                        <small style={{ display: 'block' }}>{item.addressText}</small>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      <label className="ss-label">
        {t.address}
        <textarea
          name="addressText"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          rows={2}
          maxLength={500}
        />
      </label>
    </>
  );
}
