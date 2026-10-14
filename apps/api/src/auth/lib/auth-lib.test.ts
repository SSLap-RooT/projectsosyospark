import { describe, expect, it } from 'vitest';
import { isAtLeastAge } from './age.js';
import { normalizeEmail } from './normalize-email.js';
import { isUsernameFormatValid, normalizeUsername } from './normalize-username.js';
import { validatePasswordPolicy } from './password-policy.js';
import { toPrivateProfileDto } from './profile-dto.js';
import { sanitizeReturnUrl } from './safe-return-url.js';
import { computeSessionExpiry, isSessionExpired, shouldUpdateLastSeen } from './session-expiry.js';
import { generateSessionToken, hashSessionToken } from './session-token.js';

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Alex@Example.COM ')).toBe('alex@example.com');
  });
});

describe('normalizeUsername', () => {
  it('trims and lowercases', () => {
    expect(normalizeUsername('  Ada_Lovelace ')).toBe('ada_lovelace');
  });

  it('validates url-safe usernames', () => {
    expect(isUsernameFormatValid('ada')).toBe(true);
    expect(isUsernameFormatValid('ada.lovelace')).toBe(true);
    expect(isUsernameFormatValid('-bad')).toBe(false);
    expect(isUsernameFormatValid('ab')).toBe(false);
  });
});

describe('isAtLeastAge', () => {
  const asOf = new Date('2026-07-25T12:00:00.000Z');

  it('accepts 18+', () => {
    expect(isAtLeastAge('2008-07-25', 18, asOf)).toBe(true);
    expect(isAtLeastAge('2008-07-26', 18, asOf)).toBe(false);
    expect(isAtLeastAge('2000-01-01', 18, asOf)).toBe(true);
  });

  it('rejects invalid dates', () => {
    expect(isAtLeastAge('2000-13-01', 18, asOf)).toBe(false);
    expect(isAtLeastAge('not-a-date', 18, asOf)).toBe(false);
  });
});

describe('password policy', () => {
  it('enforces length letter and digit', () => {
    expect(validatePasswordPolicy('short1')).toEqual({
      ok: false,
      reasons: expect.arrayContaining(['PASSWORD_TOO_SHORT']),
    });
    expect(validatePasswordPolicy('longpassword')).toEqual({
      ok: false,
      reasons: expect.arrayContaining(['PASSWORD_NUMBER_REQUIRED']),
    });
    expect(validatePasswordPolicy('1234567890')).toEqual({
      ok: false,
      reasons: expect.arrayContaining(['PASSWORD_LETTER_REQUIRED']),
    });
    expect(validatePasswordPolicy('ValidPass12').ok).toBe(true);
  });
});

describe('session token hash', () => {
  it('hashes deterministically and does not equal raw token', () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token, 'test-secret-at-least-32-characters!!');
    expect(hash).toHaveLength(64);
    expect(hash).not.toEqual(token);
    expect(hashSessionToken(token, 'test-secret-at-least-32-characters!!')).toBe(hash);
  });
});

describe('session expiry', () => {
  it('computes absolute and idle windows', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const windows = computeSessionExpiry(now, 1000, 100);
    expect(windows.absoluteExpiresAt.toISOString()).toBe('2026-01-01T00:16:40.000Z');
    expect(windows.idleExpiresAt.toISOString()).toBe('2026-01-01T00:01:40.000Z');
  });

  it('detects expired revoked and absolute expiry', () => {
    const now = new Date('2026-01-01T00:02:00.000Z');
    expect(
      isSessionExpired({
        now,
        expiresAt: new Date('2026-01-01T00:01:00.000Z'),
        absoluteExpiresAt: new Date('2026-01-02T00:00:00.000Z'),
        revokedAt: null,
      }),
    ).toBe(true);
    expect(
      isSessionExpired({
        now,
        expiresAt: new Date('2026-01-01T00:03:00.000Z'),
        absoluteExpiresAt: new Date('2026-01-02T00:00:00.000Z'),
        revokedAt: now,
      }),
    ).toBe(true);
  });

  it('throttles last_seen updates', () => {
    const last = new Date('2026-01-01T00:00:00.000Z');
    const now = new Date('2026-01-01T00:00:30.000Z');
    expect(shouldUpdateLastSeen(last, now, 60)).toBe(false);
    expect(shouldUpdateLastSeen(last, now, 30)).toBe(true);
  });
});

describe('safe return url', () => {
  it('allows relative paths and rejects open redirects', () => {
    expect(sanitizeReturnUrl('/profil')).toBe('/profil');
    expect(sanitizeReturnUrl('/en/profile?x=1')).toBe('/en/profile?x=1');
    expect(sanitizeReturnUrl('https://evil.example/phish')).toBe('/');
    expect(sanitizeReturnUrl('//evil.example')).toBe('/');
    expect(sanitizeReturnUrl('javascript:alert(1)')).toBe('/');
  });
});

describe('profile visibility dto', () => {
  it('hides last name when requested and never exposes birth date', () => {
    const dto = toPrivateProfileDto(
      {
        userId: '11111111-1111-1111-1111-111111111111',
        username: 'ada',
        firstName: 'Ada',
        lastName: 'Lovelace',
        hideLastName: true,
        bio: 'math',
        avatarKey: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      'ada@example.com',
    );
    expect(dto.lastName).toBeNull();
    expect(dto.displayName).toBe('Ada L*******');
    expect(dto).not.toHaveProperty('birthDate');
    expect(dto.email).toBe('ada@example.com');
    expect(dto.themePreference).toBe('light');
  });

  it('coerces a legacy system theme preference to light', () => {
    const dto = toPrivateProfileDto(
      {
        userId: '11111111-1111-1111-1111-111111111111',
        username: 'ada',
        firstName: 'Ada',
        lastName: 'Lovelace',
        hideLastName: false,
        bio: null,
        avatarKey: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        themePreference: 'system',
      },
      'ada@example.com',
    );
    expect(dto.themePreference).toBe('light');
  });
});
