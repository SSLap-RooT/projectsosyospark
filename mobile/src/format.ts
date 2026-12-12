import { catalogs } from './catalog';
import { currentLocale, dateLocale } from './locale';
import { parseDateValue } from './date-value';

export function statusLabel(status: string) {
  const states: Readonly<Record<string, string>> = catalogs[currentLocale()].states;
  return states[status] ?? status.replace(/_/g, ' ');
}
export function dateTime(value: string) {
  return (
    parseDateValue(value)?.toLocaleString(dateLocale(), { timeZone: 'Europe/Istanbul' }) ?? '—'
  );
}
/** All arithmetic stays in integer kuruş, including amounts above Number.MAX_SAFE_INTEGER. */
export function money(value: string | number | bigint) {
  const amount = BigInt(value),
    negative = amount < 0n,
    absolute = negative ? -amount : amount;
  return `${negative ? '-' : ''}${(absolute / 100n).toLocaleString(dateLocale())}${currentLocale() === 'en' ? '.' : ','}${String(absolute % 100n).padStart(2, '0')} TL`;
}
