import { describe, expect, it } from 'vitest';
import { AdminApiError } from './admin-api';
import { copy } from './admin-copy';
import { adminErrorText, isStaleAdminError } from './admin-error';

/*
 * Panelde her yazma hatası "İşlem tamamlanamadı." metnine indiği için yönetici
 * reddin nedenini göremiyordu. Bu testler arka ucun `code`/durum değerlerinin
 * anlamlı metne çevrildiğini ve bilinmeyen durumda jenerik metne düşüldüğünü
 * doğrular.
 */

const tr = copy.tr;

describe('adminErrorText', () => {
  it.each(['tr', 'en', 'de'] as const)('explains self-sanction protection in %s', (locale) => {
    expect(
      adminErrorText(locale, new AdminApiError('SANCTION_SELF_FORBIDDEN', '', 403), 'fallback'),
    ).toBe(copy[locale].errorSanctionSelf);
  });
  it('translates the codes that previously collapsed into the generic message', () => {
    expect(
      adminErrorText(
        'tr',
        new AdminApiError('ORGANIZATION_REQUIRED_DOCUMENT_NOT_ACCEPTED', '', 400),
        'x',
      ),
    ).toBe(tr.errorRequiredDocument);
    expect(adminErrorText('tr', new AdminApiError('REPORT_ALREADY_CLOSED', '', 409), 'x')).toBe(
      tr.errorReportClosed,
    );
    expect(adminErrorText('tr', new AdminApiError('EVENT_ENDED_READ_ONLY', '', 409), 'x')).toBe(
      tr.errorEventEnded,
    );
    expect(
      adminErrorText('tr', new AdminApiError('SANCTION_REQUIRES_SUPER_ADMIN', '', 403), 'x'),
    ).toBe(tr.errorSuperAdminRequired);
    // Premium ucu süper yönetici dışındaki aktörlerde `ADMIN_ONLY` döner.
    expect(adminErrorText('tr', new AdminApiError('ADMIN_ONLY', '', 403), 'x')).toBe(
      tr.errorSuperAdminRequired,
    );
  });

  it('explains why a badge assignment was refused instead of blaming the form', () => {
    // Sunucu otomatik rozetleri elle atamayı reddeder; 400'ü jenerik doğrulama
    // metnine indirmek, doğru doldurulmuş bir formu hatalı gibi gösteriyordu.
    expect(
      adminErrorText('tr', new AdminApiError('BADGE_AUTOMATIC_REQUIREMENT', '', 400), 'x'),
    ).toBe(tr.errorBadgeAutomatic);
    expect(adminErrorText('tr', new AdminApiError('BADGE_ALREADY_ASSIGNED', '', 409), 'x')).toBe(
      tr.errorBadgeAlreadyAssigned,
    );
    expect(adminErrorText('tr', new AdminApiError('BADGE_NOT_FOUND', '', 404), 'x')).toBe(
      tr.errorBadgeNotFound,
    );
    for (const locale of ['tr', 'en', 'de'] as const) {
      expect(
        adminErrorText(locale, new AdminApiError('BADGE_AUTOMATIC_REQUIREMENT', '', 400), 'x'),
      ).not.toBe(copy[locale].errorValidation);
    }
  });

  it('appends the remaining wait to the location change conflict', () => {
    const withDays = new AdminApiError('LOCATION_CHANGE_WAIT_REQUIRED', '', 409, { waitDays: 12 });
    expect(adminErrorText('tr', withDays, 'x')).toBe(
      `${tr.errorLocationWait} ${tr.errorLocationWaitDays.replace('{days}', '12')}`,
    );
    // Ayrıntı yoksa veya sayı değilse yalnızca kural metni gösterilir.
    expect(
      adminErrorText('tr', new AdminApiError('LOCATION_CHANGE_WAIT_REQUIRED', '', 409), 'x'),
    ).toBe(tr.errorLocationWait);
    const bogus = new AdminApiError('LOCATION_CHANGE_WAIT_REQUIRED', '', 409, { waitDays: '12' });
    expect(adminErrorText('tr', bogus, 'x')).toBe(tr.errorLocationWait);
  });

  it('falls back to the HTTP status when the code has no dedicated text', () => {
    expect(adminErrorText('tr', new AdminApiError('UNKNOWN_CODE', '', 403), 'x')).toBe(
      tr.errorForbidden,
    );
    expect(adminErrorText('tr', new AdminApiError('UNKNOWN_CODE', '', 404), 'x')).toBe(
      tr.errorRecordStale,
    );
    expect(adminErrorText('tr', new AdminApiError('UNKNOWN_CODE', '', 409), 'x')).toBe(
      tr.errorConflict,
    );
    expect(adminErrorText('tr', new AdminApiError('UNKNOWN_CODE', '', 429), 'x')).toBe(
      tr.errorRateLimited,
    );
    expect(adminErrorText('tr', new AdminApiError('UNKNOWN_CODE', '', 422), 'x')).toBe(
      tr.errorValidation,
    );
  });

  it('keeps the caller fallback for non-API failures and unhandled statuses', () => {
    expect(adminErrorText('tr', new Error('boom'), 'fallback')).toBe('fallback');
    expect(adminErrorText('tr', new AdminApiError('UNKNOWN_CODE', '', 500), 'fallback')).toBe(
      'fallback',
    );
  });

  it('treats 404 and 409 as stale state so the list can be refreshed', () => {
    expect(isStaleAdminError(new AdminApiError('X', '', 404))).toBe(true);
    expect(isStaleAdminError(new AdminApiError('X', '', 409))).toBe(true);
    expect(isStaleAdminError(new AdminApiError('X', '', 400))).toBe(false);
    expect(isStaleAdminError(new Error('boom'))).toBe(false);
  });
});
