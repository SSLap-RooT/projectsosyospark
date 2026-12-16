import type { Locale } from '../features/locale';

const intlLocale: Record<Locale, string> = { tr: 'tr-TR', en: 'en-GB', de: 'de-DE' };

/** Kuruş string -> grouped currency text. Never uses floating point math. */
export function formatMoney(
  kurus: string | number | null | undefined,
  locale: Locale = 'tr',
): string {
  const raw = kurus === null || kurus === undefined ? '0' : String(kurus);
  const negative = raw.startsWith('-');
  const digits = (negative ? raw.slice(1) : raw).replace(/\D/g, '') || '0';
  const padded = digits.padStart(3, '0');
  const lira = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
  const cents = padded.slice(-2);
  const grouped = new Intl.NumberFormat(intlLocale[locale]).format(BigInt(lira));
  const decimal = locale === 'en' ? '.' : ',';
  return `${negative ? '-' : ''}${grouped}${decimal}${cents} ₺`;
}

export function formatCount(value: number | null | undefined, locale: Locale = 'tr'): string {
  return new Intl.NumberFormat(intlLocale[locale]).format(value ?? 0);
}

export function formatDate(iso: string | null | undefined, locale: Locale = 'tr'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso: string | null | undefined, locale: Locale = 'tr'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTime(iso: string | null | undefined, locale: Locale = 'tr'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Day + short month, for calendar chips on event cards. */
export function formatDayChip(
  iso: string | null | undefined,
  locale: Locale = 'tr',
): { day: string; month: string } {
  if (!iso) return { day: '--', month: '' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { day: '--', month: '' };
  return {
    day: new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
    }).format(date),
    month: new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone: 'Europe/Istanbul',
      month: 'short',
    }).format(date),
  };
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31536000],
  ['month', 2592000],
  ['week', 604800],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
];

/** Social-style short relative time ("3 sa önce"), falls back to a date after a year. */
export function formatRelative(iso: string | null | undefined, locale: Locale = 'tr'): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  const absolute = Math.abs(seconds);
  const formatter = new Intl.RelativeTimeFormat(intlLocale[locale], {
    numeric: 'auto',
    style: 'narrow',
  });
  if (absolute < 45) {
    return formatter.format(0, 'second').replace('0', '').trim() || formatter.format(-1, 'minute');
  }
  for (const [unit, size] of units) {
    if (absolute >= size) {
      const value = Math.round(seconds / size);
      return formatter.format(-value, unit);
    }
  }
  return formatter.format(-Math.round(seconds / 60), 'minute');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}
