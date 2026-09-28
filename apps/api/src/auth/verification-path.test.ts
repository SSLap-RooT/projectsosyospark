import { describe, expect, it } from 'vitest';
import { emailVerificationPath } from './verification-path.js';

describe('emailVerificationPath', () => {
  it('maps each supported locale to its localized verification page', () => {
    expect(emailVerificationPath('tr')).toBe('/eposta-dogrula');
    expect(emailVerificationPath('en')).toBe('/en/verify-email');
    expect(emailVerificationPath('de')).toBe('/de/email-bestaetigen');
  });

  it('falls back to the default locale when none is provided', () => {
    expect(emailVerificationPath()).toBe('/eposta-dogrula');
    expect(emailVerificationPath(null)).toBe('/eposta-dogrula');
  });
});
