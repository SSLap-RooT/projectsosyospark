import type { RegisterLocale } from '@sosyospark/contracts';

/**
 * Kayıt sırasında seçilen arayüz diline göre e-posta doğrulama sayfası.
 *
 * API, web uygulamasının rota tablosunu (`apps/web/src/features/auth/routes.ts`)
 * içe aktaramaz; bu yüzden eşleme burada tutulur. Dil gönderilmezse varsayılan
 * dil (tr) kullanılır — böylece eski istemciler bozulmaz.
 *
 * Rota hedefleri: `apps/web/src/app/eposta-dogrula`, `.../en/verify-email`,
 * `.../de/email-bestaetigen`.
 */
const EMAIL_VERIFICATION_PATHS: Record<RegisterLocale, string> = {
  tr: '/eposta-dogrula',
  en: '/en/verify-email',
  de: '/de/email-bestaetigen',
};

export const DEFAULT_REGISTER_LOCALE: RegisterLocale = 'tr';

export function emailVerificationPath(locale?: RegisterLocale | null): string {
  return EMAIL_VERIFICATION_PATHS[locale ?? DEFAULT_REGISTER_LOCALE];
}
