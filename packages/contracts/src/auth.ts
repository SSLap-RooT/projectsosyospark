import { businessPointSchema } from './live-map.js';
import { usernameSchema, businessHandleSchema } from './username.js';
export * from './username.js';
import { z } from 'zod';
import { userLocationSchema } from './locations.js';
import {
  organizationMembershipRoleSchema,
  organizationStatusSchema,
  organizationTypeSchema,
} from './organizations.js';
import { premiumEntitlementSummarySchema } from './premium.js';

export const AUTH_ERROR_CODES = [
  'VALIDATION_FAILED',
  'CAPTCHA_REQUIRED',
  'CAPTCHA_FAILED',
  'CAPTCHA_UNAVAILABLE',
  'EMAIL_TAKEN',
  'USERNAME_TAKEN',
  'USERNAME_RESERVED',
  'UNDERAGE',
  'INVALID_CREDENTIALS',
  'ACCOUNT_UNAVAILABLE',
  'EMAIL_NOT_VERIFIED',
  'EMAIL_VERIFICATION_TOKEN_INVALID',
  'UNAUTHORIZED',
  'FORBIDDEN_ORIGIN',
  'ACCOUNT_KIND_FORBIDDEN',
  'RATE_LIMITED',
  'PASSWORD_REUSE',
  'CURRENT_PASSWORD_INVALID',
  'PASSWORD_RESET_TOKEN_INVALID',
  'PASSWORD_CHANGE_CODE_INVALID',
  'CONSENT_REQUIRED',
] as const;

export const authErrorCodeSchema = z.enum(AUTH_ERROR_CODES);
export type AuthErrorCode = z.infer<typeof authErrorCodeSchema>;

export const PASSWORD_VALIDATION_CODES = [
  'PASSWORD_TOO_SHORT',
  'PASSWORD_TOO_LONG',
  'PASSWORD_LETTER_REQUIRED',
  'PASSWORD_NUMBER_REQUIRED',
] as const;

export const passwordValidationCodeSchema = z.enum(PASSWORD_VALIDATION_CODES);
export type PasswordValidationCode = z.infer<typeof passwordValidationCodeSchema>;

export function getPasswordValidationErrors(password: string): PasswordValidationCode[] {
  const errors: PasswordValidationCode[] = [];
  if (password.length < 10) {
    errors.push('PASSWORD_TOO_SHORT');
  }
  if (password.length > 128) {
    errors.push('PASSWORD_TOO_LONG');
  }
  if (!/[A-Za-z]/.test(password)) {
    errors.push('PASSWORD_LETTER_REQUIRED');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('PASSWORD_NUMBER_REQUIRED');
  }
  return errors;
}

export const passwordSchema = z
  .string()
  .min(10, { message: 'PASSWORD_TOO_SHORT' })
  .max(128, { message: 'PASSWORD_TOO_LONG' })
  .regex(/[A-Za-z]/, { message: 'PASSWORD_LETTER_REQUIRED' })
  .regex(/[0-9]/, { message: 'PASSWORD_NUMBER_REQUIRED' });

export const accountKindSchema = z.enum(['member', 'business', 'institution']);

const consentTrue = z.literal(true, { error: 'CONSENT_REQUIRED' });

/**
 * Kayıt sırasında arayüz dili. Doğrulama e-postasındaki bağlantının dil
 * önekini (`/eposta-dogrula`, `/en/verify-email`, `/de/email-bestaetigen`)
 * belirlemek için kullanılır. Gönderilmezse varsayılan dil (tr) kullanılır.
 */
export const registerLocaleSchema = z.enum(['tr', 'en', 'de']);

/** Store phone numbers in E.164; accept common Turkish local notation as input. */
export const phoneNumberSchema = z
  .string({ error: 'PHONE_REQUIRED' })
  .trim()
  .max(40, 'PHONE_INVALID')
  .regex(/^[+\d\s().-]+$/, 'PHONE_INVALID')
  .transform((value) => {
    const compact = value.replace(/[\s().-]/g, '');
    if (compact.startsWith('00')) return `+${compact.slice(2)}`;
    if (/^0\d{10}$/.test(compact)) return `+90${compact.slice(1)}`;
    if (/^\d{10}$/.test(compact)) return `+90${compact}`;
    if (/^90\d{10}$/.test(compact)) return `+${compact}`;
    return compact;
  })
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, 'PHONE_INVALID'));

export const invitationSchema = z
  .string()
  .regex(/^\/(etkinlikler|gruplar)\/[a-z0-9][a-z0-9-]{0,159}$/);
export const registerRequestSchema = z.object({
  invitation: invitationSchema.optional(),
  email: z.string().trim().email().max(320),
  phone: phoneNumberSchema,
  password: passwordSchema,
  username: usernameSchema,
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'BIRTH_DATE_INVALID' }),
  hideLastName: z.boolean().default(false),
  termsAccepted: consentTrue,
  privacyAccepted: consentTrue,
  locale: registerLocaleSchema.optional(),
  /** Cloudflare Turnstile jetonu. Sunucuda anahtar tanımlıysa zorunludur. */
  captchaToken: z.string().trim().max(4096).optional(),
});

export const registerBusinessRequestSchema = z.object({
  mapLocation: businessPointSchema,
  // Older Android releases omit the field and still get an auto-generated handle.
  businessHandle: businessHandleSchema.optional(),
  email: z.string().trim().email().max(320),
  phone: phoneNumberSchema,
  password: passwordSchema,
  legalName: z.string().trim().min(2).max(160),
  addressText: z.string().trim().min(5).max(500),
  provinceId: z.string().uuid(),
  districtId: z.string().uuid(),
  termsAccepted: consentTrue,
  privacyAccepted: consentTrue,
  locale: registerLocaleSchema.optional(),
  /** Cloudflare Turnstile jetonu. Sunucuda anahtar tanımlıysa zorunludur. */
  captchaToken: z.string().trim().max(4096).optional(),
});

export const registerInstitutionRequestSchema = z.object({
  email: z.string().trim().email().max(320),
  password: passwordSchema,
  legalName: z.string().trim().min(2).max(160),
  addressText: z.string().trim().min(5).max(500),
  phone: phoneNumberSchema,
  provinceId: z.string().uuid(),
  districtId: z.string().uuid(),
  termsAccepted: consentTrue,
  privacyAccepted: consentTrue,
  locale: registerLocaleSchema.optional(),
  /** Cloudflare Turnstile jetonu. Sunucuda anahtar tanımlıysa zorunludur. */
  captchaToken: z.string().trim().max(4096).optional(),
});

export const managedOrganizationSchema = z.object({
  publicId: z.string().uuid(),
  profilePublicId: z.string().uuid(),
  type: organizationTypeSchema,
  legalName: z.string(),
  displayName: z.string(),
  status: organizationStatusSchema,
  rejectionReason: z.string().nullable(),
  viewerRole: organizationMembershipRoleSchema,
});

export const loginRequestSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
});

export const changePasswordRequestSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/),
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
    newPasswordConfirmation: z.string().min(1).max(128),
  })
  .superRefine((value, ctx) => {
    if (value.newPassword !== value.newPasswordConfirmation) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPasswordConfirmation'],
        message: 'PASSWORD_CONFIRMATION_MISMATCH',
      });
    }
  });

export const emailVerificationRequestSchema = z.object({
  token: z.string().min(32).max(512),
});

export const resendEmailVerificationRequestSchema = z.object({
  email: z.string().trim().email().max(320),
  locale: registerLocaleSchema.optional(),
});

export const registrationPendingResponseSchema = z.object({
  ok: z.literal(true),
  verificationRequired: z.literal(true),
});

export const passwordChangeCodeResponseSchema = z.object({
  ok: z.literal(true),
  maskedEmail: z.string(),
});

export const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().email().max(320),
});

export const forgotPasswordResponseSchema = z.object({
  ok: z.literal(true),
  message: z.string(),
});

export const resetPasswordRequestSchema = z
  .object({
    token: z.string().min(32).max(512),
    password: passwordSchema,
    passwordConfirmation: z.string().min(1).max(128),
  })
  .superRefine((value, ctx) => {
    if (value.password !== value.passwordConfirmation) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['passwordConfirmation'],
        message: 'PASSWORD_CONFIRMATION_MISMATCH',
      });
    }
  });

export const themePreferenceSchema = z.enum(['light', 'dark']);

export function normalizeThemePreference(value: unknown): 'light' | 'dark' {
  return value === 'dark' ? 'dark' : 'light';
}

export const updateProfileRequestSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    username: usernameSchema.optional(),
    hideLastName: z.boolean().optional(),
    friendListVisibility: z.enum(['public', 'friends', 'private']).optional(),
    bio: z.string().trim().max(500).nullable().optional(),
    themePreference: themePreferenceSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'EMPTY_UPDATE',
  });

export const publicProfileSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  displayName: z.string(),
  hideLastName: z.boolean(),
  bio: z.string().nullable(),
  avatarKey: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  coverUrl: z.string().nullable().optional(),
  memberSince: z.string().datetime(),
});

export const privateProfileSchema = publicProfileSchema.extend({
  email: z.string().email(),
  friendListVisibility: z.enum(['public', 'friends', 'private']).optional(),
  themePreference: themePreferenceSchema,
});

export const profileChangeSchema = z.object({
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  username: z.string().nullable(),
});
export const profileChangeQueueSchema = z.object({
  requests: z.array(
    z.object({
      id: z.string().uuid(),
      requestedAt: z.string().datetime(),
      current: z.object({ firstName: z.string(), lastName: z.string(), username: z.string() }),
      proposed: profileChangeSchema,
    }),
  ),
});
export const profileChangeDecisionSchema = z
  .object({ decision: z.enum(['approve', 'reject']) })
  .strict();
export const sessionUserSchema = z.object({
  pendingProfileChange: profileChangeSchema.nullable().optional(),
  id: z.string().uuid(),
  email: z.string().email(),
  status: z.enum(['active', 'suspended', 'disabled']),
  emailVerified: z.boolean(),
  hasLocation: z.boolean(),
  location: userLocationSchema.nullable(),
  profile: privateProfileSchema,
  premium: premiumEntitlementSummarySchema,
  accountKind: accountKindSchema,
  managedOrganization: managedOrganizationSchema.nullable(),
  platformRole: z.enum(['standard_user', 'super_admin', 'province_admin', 'district_admin']),
  interestSurveyCompleted: z.boolean(),
  interestSurveyRequired: z.boolean(),
});

export const sessionResponseSchema = z.object({
  authenticated: z.literal(true),
  user: sessionUserSchema,
});

export const unauthenticatedSessionResponseSchema = z.object({
  authenticated: z.literal(false),
});

export const authSuccessResponseSchema = z.object({
  ok: z.literal(true),
  user: sessionUserSchema,
});

export const apiErrorResponseSchema = z.object({
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
});

export type ThemePreference = z.infer<typeof themePreferenceSchema>;
export type AccountKind = z.infer<typeof accountKindSchema>;
export type RegisterLocale = z.infer<typeof registerLocaleSchema>;
export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type RegisterBusinessRequest = z.infer<typeof registerBusinessRequestSchema>;
export type RegisterInstitutionRequest = z.infer<typeof registerInstitutionRequestSchema>;
export type ManagedOrganization = z.infer<typeof managedOrganizationSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
export type EmailVerificationRequest = z.infer<typeof emailVerificationRequestSchema>;
export type ResendEmailVerificationRequest = z.infer<typeof resendEmailVerificationRequestSchema>;
export type RegistrationPendingResponse = z.infer<typeof registrationPendingResponseSchema>;
export type PasswordChangeCodeResponse = z.infer<typeof passwordChangeCodeResponseSchema>;
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>;
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;
export type PublicProfile = z.infer<typeof publicProfileSchema>;
export type PrivateProfile = z.infer<typeof privateProfileSchema>;
export type SessionUser = z.infer<typeof sessionUserSchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export type AuthSuccessResponse = z.infer<typeof authSuccessResponseSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
