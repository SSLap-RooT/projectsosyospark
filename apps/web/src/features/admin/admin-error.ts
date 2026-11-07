import type { Locale } from '../locale';
import { AdminApiError } from './admin-api';
import { copy } from './admin-copy';

/*
 * Yönetim panelindeki yazma işlemlerinin hata metni.
 *
 * Arka uç her hatada makine tarafından okunabilir bir `code` ve HTTP durumu
 * döner; panel bunları tek bir "İşlem tamamlanamadı." metnine indiriyordu.
 * Bu yüzden yönetici, işlemin neden reddedildiğini (yetki, bayat kayıt,
 * karşılanmamış ön koşul) hiç göremiyordu.
 */

/** Arka uç `code` değerlerinin doğrudan karşılıkları. */
function messageForCode(t: (typeof copy)[Locale], code: string): string | null {
  const messages: Record<string, string> = {
    ORGANIZATION_REQUIRED_DOCUMENT_NOT_ACCEPTED: t.errorRequiredDocument,
    ORGANIZATION_NOT_FOUND: t.errorRecordStale,
    REPORT_ALREADY_CLOSED: t.errorReportClosed,
    VALIDATION_FAILED: t.errorValidation,
    EVENT_ENDED_READ_ONLY: t.errorEventEnded,
    SANCTION_REQUIRES_SUPER_ADMIN: t.errorSuperAdminRequired,
    SANCTION_SELF_FORBIDDEN: t.errorSanctionSelf,
    SANCTION_PRIVILEGED_TARGET_FORBIDDEN: t.errorSanctionPrivileged,
    // Premium ucu süper yönetici dışındaki aktörlerde bu kodu döner.
    ADMIN_ONLY: t.errorSuperAdminRequired,
    // Rozet atama ucu bu kodları 400/404/409 ile döner. Eşlenmezlerse hepsi
    // "Gönderilen bilgiler geçersiz." metnine düşer ve yönetici, formun
    // doğru olduğu hâlde neden reddedildiğini anlayamaz.
    BADGE_AUTOMATIC_REQUIREMENT: t.errorBadgeAutomatic,
    BADGE_ALREADY_ASSIGNED: t.errorBadgeAlreadyAssigned,
    BADGE_NOT_FOUND: t.errorBadgeNotFound,
  };
  return messages[code] ?? null;
}

/**
 * Bekleme süresi kalan konum değişikliği talebi: arka uç `details` içinde
 * `waitDays` gönderir, mesaja eklenir. Aksi hâlde yönetici nedenini bilmeden
 * aynı talebi tekrar tekrar onaylamayı dener.
 */
function locationWaitText(t: (typeof copy)[Locale], cause: AdminApiError): string {
  const waitDays = cause.details?.waitDays;
  if (typeof waitDays === 'number' && Number.isFinite(waitDays) && waitDays > 0) {
    return `${t.errorLocationWait} ${t.errorLocationWaitDays.replace('{days}', String(waitDays))}`;
  }
  return t.errorLocationWait;
}

/**
 * Kaydın durumu bu işlemden önce değişmişse liste tazelenmelidir; aksi hâlde
 * yönetici artık geçersiz olan bir satıra bakmaya devam eder.
 */
export function isStaleAdminError(cause: unknown): boolean {
  return cause instanceof AdminApiError && (cause.status === 404 || cause.status === 409);
}

export function adminErrorText(locale: Locale, cause: unknown, fallback: string): string {
  if (!(cause instanceof AdminApiError)) return fallback;
  const t = copy[locale];
  if (cause.code === 'LOCATION_CHANGE_WAIT_REQUIRED') return locationWaitText(t, cause);
  const byCode = messageForCode(t, cause.code);
  if (byCode) return byCode;
  if (cause.status === 403) return t.errorForbidden;
  if (cause.status === 404) return t.errorRecordStale;
  if (cause.status === 409) return t.errorConflict;
  if (cause.status === 429) return t.errorRateLimited;
  if (cause.status === 400 || cause.status === 422) return t.errorValidation;
  return fallback;
}

/** `useQueue` seçeneği olarak kullanılmak üzere bağlanmış sürüm. */
export function adminErrorDescriber(locale: Locale): (cause: unknown) => string {
  return (cause) => adminErrorText(locale, cause, copy[locale].error);
}
