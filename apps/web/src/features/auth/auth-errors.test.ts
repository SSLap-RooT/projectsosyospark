import { describe, expect, it } from 'vitest';
import { getMessages } from '../locale';
import { mapAuthError, mapAuthFieldError } from './auth-errors';

describe('auth error mapping', () => {
  it('never returns a raw backend code to the user', () => {
    const tr = getMessages('tr').auth;
    expect(mapAuthFieldError('UNDERAGE', tr)).toBe(tr.errorUnderage);
    expect(mapAuthFieldError('UNDERAGE', tr)).not.toBe('UNDERAGE');
    expect(mapAuthFieldError('USERNAME_RESERVED', tr)).toBe(tr.errorUsernameReserved);
    expect(mapAuthFieldError('SOME_UNKNOWN_CODE', tr)).toBe(tr.errorGeneric);
    expect(mapAuthError('UNDERAGE', tr)).toBe(tr.errorUnderage);
    expect(mapAuthError('USERNAME_RESERVED', tr)).toBe(tr.errorUsernameReserved);
    expect(mapAuthError('WEIRD_CODE', tr)).toBe(tr.errorGeneric);
  });

  it('maps every captcha failure to its own message instead of the generic one', () => {
    const tr = getMessages('tr').auth;
    // Turnstile fail-closed olduğu için bu kodlar kayıt akışında gerçekten
    // görülür; genel mesaja düşerlerse kullanıcı ne olduğunu anlayamaz.
    expect(mapAuthError('CAPTCHA_REQUIRED', tr)).toBe(tr.errorCaptchaRequired);
    expect(mapAuthError('CAPTCHA_FAILED', tr)).toBe(tr.errorCaptchaFailed);
    expect(mapAuthError('CAPTCHA_UNAVAILABLE', tr)).toBe(tr.errorCaptchaUnavailable);
    for (const code of ['CAPTCHA_REQUIRED', 'CAPTCHA_FAILED', 'CAPTCHA_UNAVAILABLE']) {
      expect(mapAuthError(code, tr)).not.toBe(tr.errorGeneric);
    }
  });
});
