import { z } from 'zod';

export const passportVisibilitySchema = z.enum(['public', 'friends', 'private']);
export const updatePassportVisibilitySchema = z
  .object({ visibility: passportVisibilitySchema })
  .strict();
export const passportStampSchema = z.object({
  code: z.string(),
  title: z.string(),
  description: z.string(),
  iconKey: z.string(),
  category: z.string(),
  earnedAt: z.string().datetime().nullable(),
});
export const passportBadgeSchema = z.object({
  slug: z.string(),
  title: z.string(),
  earnedAt: z.string().datetime(),
  iconUrl: z.string().nullable(),
});
export const passportAttendanceSchema = z.object({
  title: z.string(),
  startsAt: z.string().datetime(),
  verifiedAt: z.string().datetime(),
  venueName: z.string().nullable(),
  province: z.string().nullable(),
  district: z.string().nullable(),
});
export const passportShareStateSchema = z.object({
  enabled: z.boolean(),
  shareId: z.string().uuid().nullable(),
});
export const updatePassportShareSchema = z.object({ enabled: z.boolean() }).strict();
// Ayrı allowlist: owner response'u anonim response'a dönüştürmek için kullanılmaz.
export const publicPassportResponseSchema = z
  .object({
    profile: z
      .object({
        displayName: z.string(),
        avatarUrl: z.string().nullable(),
        memberSince: z.string().datetime(),
      })
      .strict(),
    badges: z.array(passportBadgeSchema).max(12),
    attendance: z.array(passportAttendanceSchema),
  })
  .strict();
export const passportResponseSchema = z.object({
  profile: z.object({
    userId: z.string().uuid(),
    username: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    memberSince: z.string().datetime(),
    birthDate: z.string().nullable().optional(),
    province: z.string().nullable().optional(),
    district: z.string().nullable().optional(),
  }),
  visibility: passportVisibilitySchema,
  isOwner: z.boolean(),
  stamps: z.array(passportStampSchema),
  stats: z.object({ earnedStampCount: z.number().int().nonnegative() }),
  badges: z.array(passportBadgeSchema).max(12).default([]),
  attendance: z.array(passportAttendanceSchema).default([]),
  share: passportShareStateSchema.optional(),
});
export type PublicPassportResponse = z.infer<typeof publicPassportResponseSchema>;
export type PassportShareState = z.infer<typeof passportShareStateSchema>;
export type PassportBadge = z.infer<typeof passportBadgeSchema>;
export type PassportAttendance = z.infer<typeof passportAttendanceSchema>;
export type PassportVisibility = z.infer<typeof passportVisibilitySchema>;
export type PassportResponse = z.infer<typeof passportResponseSchema>;
