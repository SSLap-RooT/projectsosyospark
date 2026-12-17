import { describe, expect, it } from 'vitest';
import {
  getPasswordValidationErrors,
  isReservedUsername,
  loginRequestSchema,
  normalizeThemePreference,
  passwordSchema,
  phoneNumberSchema,
  resetPasswordRequestSchema,
  registerBusinessRequestSchema,
  registerInstitutionRequestSchema,
  registerRequestSchema,
  themePreferenceSchema,
  updateProfileRequestSchema,
  usernameSchema,
  businessHandleSchema,
  businessHandleIssue,
} from './auth.js';

describe('auth contracts', () => {
  it('accepts a valid register payload', () => {
    const parsed = registerRequestSchema.parse({
      email: 'ada@gmail.com',
      phone: '+905551112233',
      password: 'ValidPass12',
      username: 'ada_lovelace',
      firstName: 'Ada',
      lastName: 'Lovelace',
      birthDate: '1990-12-10',
      hideLastName: false,
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(parsed.email).toBe('ada@gmail.com');
  });

  it('treats register locale as optional and rejects unknown locales', () => {
    const base = {
      email: 'ada@gmail.com',
      phone: '+905551112233',
      password: 'ValidPass12',
      username: 'ada_lovelace',
      firstName: 'Ada',
      lastName: 'Lovelace',
      birthDate: '1990-12-10',
      hideLastName: false,
      termsAccepted: true,
      privacyAccepted: true,
    };
    expect(registerRequestSchema.parse(base).locale).toBeUndefined();
    expect(registerRequestSchema.parse({ ...base, locale: 'de' }).locale).toBe('de');
    expect(registerRequestSchema.safeParse({ ...base, locale: 'fr' }).success).toBe(false);
  });

  it('accepts business and institution register payloads without personal owner fields', () => {
    const business = registerBusinessRequestSchema.parse({
      mapLocation: { latitude: 40.65, longitude: 35.81, confirmed: true },
      email: 'cafe@corelap.com',
      phone: '+905551112233',
      password: 'ValidPass12',
      legalName: 'Kahve Dünyası',
      addressText: 'Muratpaşa Mah. 12',
      provinceId: '00000000-0000-4000-8000-000000000002',
      districtId: '00000000-0000-4000-8000-000000000003',
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(business.legalName).toBe('Kahve Dünyası');
    expect(
      registerInstitutionRequestSchema.parse({
        email: 'belediye@hotmail.com',
        password: 'ValidPass12',
        legalName: 'Muratpaşa Belediyesi',
        addressText: 'Belediye Caddesi 1',
        phone: '+905551112233',
        provinceId: '00000000-0000-4000-8000-000000000002',
        districtId: '00000000-0000-4000-8000-000000000003',
        termsAccepted: true,
        privacyAccepted: true,
      }).phone,
    ).toBe('+905551112233');
  });

  it('rejects weak passwords and bad usernames', () => {
    const password = passwordSchema.safeParse('short');
    expect(password.success).toBe(false);
    if (!password.success) {
      expect(password.error.issues.map((issue) => issue.message)).toEqual(
        expect.arrayContaining(['PASSWORD_TOO_SHORT', 'PASSWORD_NUMBER_REQUIRED']),
      );
    }
    expect(usernameSchema.safeParse('ab').success).toBe(false);
    expect(loginRequestSchema.safeParse({ email: 'x', password: 'y' }).success).toBe(false);
  });

  it.each([
    'admin',
    'ADMIN',
    ' admin ',
    'yönetici',
    'YÖNETİCİ',
    'yonetici',
    'moderatör',
    'MODERATOR',
  ])('rejects the reserved username %j after exact Unicode-aware normalization', (username) => {
    expect(isReservedUsername(username)).toBe(true);
    const result = usernameSchema.safeParse(username);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message === 'USERNAME_RESERVED')).toBe(true);
    }
  });

  it.each([
    'root',
    'ROOT',
    'superadmin',
    'sysadmin',
    'admin1',
    'admin_2',
    'admin.root',
    'admın',
    'YÖNETİCİ1',
    'moderator_9',
    'destek2',
    'support-3',
    'sosyospark',
    'sosyospark1',
  ])('rejects the reserved root or stem variant %j', (username) => {
    expect(isReservedUsername(username)).toBe(true);
    const result = usernameSchema.safeParse(username);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message === 'USERNAME_RESERVED')).toBe(true);
    }
  });

  it.each(['admincan', 'moderatorum', 'supporter', 'normal_user'])(
    'allows the non-reserved username %j',
    (username) => {
      expect(isReservedUsername(username)).toBe(false);
      expect(usernameSchema.safeParse(username).success).toBe(true);
    },
  );

  it('returns stable machine codes for password validation', () => {
    expect(getPasswordValidationErrors('Short1234')).toEqual(['PASSWORD_TOO_SHORT']);
    expect(getPasswordValidationErrors('passwordonly')).toEqual(['PASSWORD_NUMBER_REQUIRED']);
    expect(getPasswordValidationErrors('1234567890')).toEqual(['PASSWORD_LETTER_REQUIRED']);
    expect(getPasswordValidationErrors('ValidPass12')).toEqual([]);
  });

  it('reuses password policy and requires matching reset passwords', () => {
    expect(
      resetPasswordRequestSchema.safeParse({
        token: 'a'.repeat(43),
        password: 'ValidPass12',
        passwordConfirmation: 'DifferentPass12',
      }).success,
    ).toBe(false);
    expect(
      resetPasswordRequestSchema.safeParse({
        token: 'a'.repeat(43),
        password: 'ValidPass12',
        passwordConfirmation: 'ValidPass12',
      }).success,
    ).toBe(true);
  });

  it('rejects empty profile updates', () => {
    expect(updateProfileRequestSchema.safeParse({}).success).toBe(false);
  });

  it('accepts only light and dark theme preferences', () => {
    expect(themePreferenceSchema.parse('light')).toBe('light');
    expect(themePreferenceSchema.parse('dark')).toBe('dark');
    expect(themePreferenceSchema.safeParse('system').success).toBe(false);
    expect(normalizeThemePreference('system')).toBe('light');
    expect(updateProfileRequestSchema.safeParse({ themePreference: 'dark' }).success).toBe(true);
    expect(updateProfileRequestSchema.safeParse({ themePreference: 'system' }).success).toBe(false);
  });
});

describe('registration phone numbers', () => {
  it.each([
    '0555 111 22 33',
    '5551112233',
    '905551112233',
    '+90 (555) 111-22-33',
    '00905551112233',
  ])('normalizes %s to E.164', (value) =>
    expect(phoneNumberSchema.parse(value)).toBe('+905551112233'),
  );
  it.each([undefined, '', '1234', 'abc05551112233', '+00012345678', '++905551112233'])(
    'rejects missing or invalid phone %s',
    (value) => expect(phoneNumberSchema.safeParse(value).success).toBe(false),
  );
  it('accepts international phone numbers', () =>
    expect(phoneNumberSchema.parse('+49 151 23456789')).toBe('+4915123456789'));
});

describe('business handles', () => {
  it('uses one canonical address and refuses reserved routes and ambiguous paths', () => {
    expect(businessHandleSchema.parse(' @Ada-Kahve2 ')).toBe('ada-kahve2');
    for (const name of [
      'ab',
      '@',
      '@@ada',
      'a'.repeat(33),
      'ada_kafe',
      'a--b',
      '-ada',
      'ada-',
      'admin',
      'mine',
      'Following',
      'a.b',
      'a/b',
      'a b',
    ]) {
      expect(businessHandleSchema.safeParse(name).success).toBe(false);
    }
    for (const ch of 'çÇğĞıİöÖşŞüÜ') expect(businessHandleIssue('ada' + ch)).toBe('turkish');
    expect(businessHandleIssue('aI\u0307b')).toBe('turkish');
  });
});
