import { z } from 'zod';

export const RESERVED_USERNAMES = [
  'admin',
  'administrator',
  'yonetici',
  'moderator',
  'mod',
  'sistem',
  'system',
  'destek',
  'support',
  'official',
  'resmi',
  'root',
  'superadmin',
  'superuser',
  'sysadmin',
  'webmaster',
  'editor',
  'editör',
  'operator',
  'operatör',
  'yetkili',
  'yonetim',
  'yönetim',
  'kurucu',
  'founder',
  'owner',
  'sahip',
  'hesap',
  'account',
  'kullanici',
  'kullanıcı',
  'user',
  'profil',
  'profile',
  'ekip',
  'team',
  'info',
  'bilgi',
  'iletisim',
  'iletişim',
  'contact',
  'sosyospark',
  'spark',
  'bot',
  'guest',
  'misafir',
] as const;

const reservedUsernameSet = new Set<string>(RESERVED_USERNAMES);

/**
 * Rezerve kökler: kendileri ve rakam/nokta/alt çizgi/tire ekiyle türeyen
 * biçimleri (`admin1`, `admin_2`, `admin.root`) reddedilir.
 */
export const RESERVED_USERNAME_STEMS = [
  'admin',
  'administrator',
  'yonetici',
  'moderator',
  'mod',
  'superadmin',
  'sysadmin',
  'root',
  'sosyospark',
  'destek',
  'support',
] as const;

const reservedStemPattern = new RegExp(
  `^(?:${RESERVED_USERNAME_STEMS.join('|')})(?:\\d+|[._-][a-z0-9]+)?$`,
  'u',
);

export function normalizeUsernameForReservedCheck(username: string): string {
  return username
    .trim()
    .normalize('NFKC')
    .toLocaleLowerCase('tr-TR')
    .replaceAll('ı', 'i')
    .replaceAll('ö', 'o')
    .replaceAll('ü', 'u')
    .replaceAll('ş', 's')
    .replaceAll('ğ', 'g')
    .replaceAll('ç', 'c');
}

export function isReservedUsername(username: string): boolean {
  const normalized = normalizeUsernameForReservedCheck(username);
  return reservedUsernameSet.has(normalized) || reservedStemPattern.test(normalized);
}

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9])?$/, {
    message: 'USERNAME_INVALID',
  })
  .refine((username) => !isReservedUsername(username), { message: 'USERNAME_RESERVED' });

// Validate before lowercasing so non-ASCII letters are never silently transliterated.
export const businessHandleSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^@/, ''))
  .pipe(
    z
      .string()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*$/),
  )
  .transform((value) => value.toLowerCase())
  .refine((value) => !isReservedUsername(value) && value !== 'mine' && value !== 'following', {
    message: 'USERNAME_RESERVED',
  });

export function businessHandleIssue(value: string) {
  if (/[çÇğĞıİöÖşŞüÜ]/.test(value.normalize('NFC'))) return 'turkish' as const;
  const result = businessHandleSchema.safeParse(value);
  if (result.success) return null;
  return result.error.issues.some((issue) => issue.message === 'USERNAME_RESERVED')
    ? ('unavailable' as const)
    : ('invalid' as const);
}
