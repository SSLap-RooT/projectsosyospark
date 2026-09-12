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
export const passportResponseSchema = z.object({
  profile: z.object({
    userId: z.string().uuid(),
    username: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    memberSince: z.string().datetime(),
  }),
  visibility: passportVisibilitySchema,
  isOwner: z.boolean(),
  stamps: z.array(passportStampSchema),
  stats: z.object({ earnedStampCount: z.number().int().nonnegative() }),
});
export type PassportVisibility = z.infer<typeof passportVisibilitySchema>;
export type PassportResponse = z.infer<typeof passportResponseSchema>;
