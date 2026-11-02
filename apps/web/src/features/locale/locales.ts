export const locales = ['tr', 'en', 'de'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'tr';

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function localePathPrefix(locale: Locale): string {
  return locale === 'tr' ? '' : `/${locale}`;
}

export function buildDistrictPath(locale: Locale, province: string, district: string): string {
  const base = `/${province}/${district}`;
  const prefix = localePathPrefix(locale);
  return prefix ? `${prefix}${base}` : base;
}

/** Public, crawlable province hub. Distinct from the member district feed. */
export function buildProvincePath(locale: Locale, province: string): string {
  const encoded = encodeURIComponent(province);
  if (locale === 'en') return `/en/city/${encoded}`;
  if (locale === 'de') return `/de/stadt/${encoded}`;
  return `/sehir/${encoded}`;
}

export function htmlLang(locale: Locale): string {
  return locale;
}
