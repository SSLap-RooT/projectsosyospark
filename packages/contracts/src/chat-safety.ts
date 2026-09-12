import { z } from 'zod';

export const CHAT_COOLDOWN_SECONDS = 5;

export const CHAT_SAFETY_ERROR_CODES = [
  'CHAT_LINK_NOT_ALLOWED',
  'CHAT_PHONE_NOT_ALLOWED',
  'CHAT_PROFANITY_NOT_ALLOWED',
  'CHAT_COOLDOWN',
] as const;

export const chatSafetyErrorCodeSchema = z.enum(CHAT_SAFETY_ERROR_CODES);
export type ChatSafetyErrorCode = z.infer<typeof chatSafetyErrorCodeSchema>;

export const chatBlockedTermSchema = z.object({
  publicId: z.string().uuid(),
  locale: z.string().min(2).max(8),
  term: z.string(),
  active: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const chatBlockedTermsResponseSchema = z.object({
  terms: z.array(chatBlockedTermSchema),
});

export const createChatBlockedTermSchema = z
  .object({
    term: z.string().trim().min(2).max(64),
    locale: z.string().trim().min(2).max(8).default('tr'),
    active: z.boolean().optional(),
  })
  .strict();

export const updateChatBlockedTermSchema = z
  .object({
    term: z.string().trim().min(2).max(64).optional(),
    locale: z.string().trim().min(2).max(8).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const chatBlockedTermResponseSchema = z.object({
  term: chatBlockedTermSchema,
});

export type ChatBlockedTerm = z.infer<typeof chatBlockedTermSchema>;
export type CreateChatBlockedTerm = z.infer<typeof createChatBlockedTermSchema>;
export type UpdateChatBlockedTerm = z.infer<typeof updateChatBlockedTermSchema>;
