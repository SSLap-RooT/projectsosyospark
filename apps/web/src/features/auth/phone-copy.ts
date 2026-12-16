import type { Locale } from '../locale';

export const phoneCopy: Record<Locale, { label: string; hint: string; invalid: string }> = {
  tr: {
    label: 'Telefon numarası',
    hint: 'Örnek: 0555 123 45 67. Telefon numaranız hesap kaydı için gereklidir. Herkese açık profilinizde gösterilmez.',
    invalid: 'Geçerli bir telefon numarası girin. Örnek: +90 555 123 45 67.',
  },
  en: {
    label: 'Phone number',
    hint: 'Example: +90 555 123 45 67. Your number is not shown on your public profile.',
    invalid: 'Enter a valid phone number including the country code.',
  },
  de: {
    label: 'Telefonnummer',
    hint: 'Beispiel: +90 555 123 45 67. Ihre Nummer erscheint nicht im öffentlichen Profil.',
    invalid: 'Geben Sie eine gültige Telefonnummer mit Ländervorwahl ein.',
  },
};
