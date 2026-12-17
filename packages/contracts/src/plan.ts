import type { Event } from './events.js';

export function attendanceStep(event: Event) {
  const status = event.viewerParticipation?.status;
  if (!status || !['confirmed', 'checked_in'].includes(status)) return null;
  if (event.viewerAttendance?.verifiedAt || status === 'checked_in') return 'Katılımın doğrulandı.';
  if (event.gpsAttendance && Date.parse(event.endsAt) > Date.now())
    return event.gpsAttendance.mode === 'gps_qr'
      ? 'Android uygulamasında 10 dakika GPS doğrulaması yapıp etkinlik QR kodunu okut.'
      : 'Android uygulamasında GPS doğrulamasını başlat. Alternatif olarak etkinlik kodu veya düzenleyen onayı kullanabilirsin.';
  if (event.viewerAttendance?.selfPresentAt)
    return 'Geldiğini bildirdin. Bu bildirim tek başına doğrulama sağlamaz.';
  if (Date.parse(event.endsAt) <= Date.now()) return 'Etkinlik sona erdi. Katılımın doğrulanmadı.';
  return (
    'Yerin ayrıldı. ' +
    {
      ticket: 'Girişte biletini göster.',
      event_code: 'Etkinlikte verilen kodu kullan.',
      organizer: 'Geldiğinde düzenleyiciye bildir.',
      self_present: 'Etkinlikte geldiğini bildirebilirsin. Bu yöntem doğrulama sağlamaz.',
    }[event.attendanceMode]
  );
}

export function calendarFile(
  event: Pick<Event, 'publicId' | 'title' | 'startsAt' | 'endsAt' | 'venueName'>,
) {
  const stamp = (s: string) =>
    new Date(s)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z$/, 'Z');
  const escape = (value: string) =>
    value
      .replace(/\\/g, '\\\\')
      .replace(/\r\n?|\n/g, '\\n')
      .replace(/[,;]/g, (v) => '\\' + v);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SosyoSpark//Plan//TR',
    'BEGIN:VEVENT',
    'UID:' + event.publicId + '@sosyospark',
    'DTSTAMP:' + stamp(new Date().toISOString()),
    'DTSTART:' + stamp(event.startsAt),
    'DTEND:' + stamp(event.endsAt),
    'SUMMARY:' + escape(event.title),
    'LOCATION:' + escape(event.venueName ?? ''),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map((line) => line.match(/.{1,18}/gu)?.join('\r\n ') ?? '')
    .join('\r\n');
}
export function shareablePlan(event: Event) {
  return (
    event.status === 'published' &&
    !event.organizer.groupSlug &&
    Date.parse(event.endsAt) > Date.now()
  );
}
export function planInvitation(origin: string, slugs: string[]) {
  return [
    'Hangisine gidelim?',
    ...Array.from(new Set(slugs))
      .slice(0, 3)
      .map((slug) => origin + '/etkinlikler/' + encodeURIComponent(slug)),
  ].join('\n');
}
