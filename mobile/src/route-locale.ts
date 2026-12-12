export type Locale = 'tr' | 'en' | 'de';
export const isLocale = (value: string): value is Locale => ['tr', 'en', 'de'].includes(value);
