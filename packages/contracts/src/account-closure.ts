import { z } from 'zod';

export const closureReasons = {
  unused: 'Artık kullanmıyorum',
  privacy: 'Gizlilik veya güvenlik endişelerim var',
  unwanted: 'Rahatsız edici mesaj veya içeriklerle karşılaşıyorum',
  problems: 'Teknik sorunlar yaşıyorum',
  duplicate: 'Başka bir hesabım var',
  other: 'Diğer',
  unspecified: 'Belirtmek istemiyorum',
} as const;
export const closureReasonSchema = z.enum([
  'unused',
  'privacy',
  'unwanted',
  'problems',
  'duplicate',
  'other',
  'unspecified',
]);
export const requestClosureSchema = z
  .object({
    reason: closureReasonSchema,
    confirmed: z.literal(true),
    password: z.string().min(1).max(256),
  })
  .strict();
const reference = z
  .string()
  .trim()
  .min(3)
  .max(100)
  .regex(/^[\p{L}\p{N} ._/-]+$/u);
export const closureDecisionSchema = z.discriminatedUnion('decision', [
  z
    .object({
      decision: z.literal('approve'),
      responseReference: reference,
      recipientReview: reference,
    })
    .strict(),
  z
    .object({
      decision: z.literal('reject'),
      responseReference: reference,
      rejectionReason: z.string().trim().min(15).max(800),
    })
    .strict(),
]);
export type ClosureDecision = z.infer<typeof closureDecisionSchema>;
export const closureStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled', 'erased']),
  requestedAt: z.string().datetime(),
  replyDueAt: z.string().datetime(),
  rejectionReason: z.string().nullable(),
  eraseAt: z.string().datetime().nullable(),
});
export const closureResponseSchema = z.object({ request: closureStatusSchema.nullable() });
export const closureQueueSchema = z.object({
  requests: z.array(
    closureStatusSchema.extend({
      preservedUntil: z.string().datetime().nullable(),
      username: z.string(),
      userId: z.string().uuid(),
      reason: closureReasonSchema.nullable(),
    }),
  ),
});
export const preservationSchema = z
  .object({
    caseNumber: z
      .string()
      .trim()
      .min(3)
      .max(100)
      .regex(/^[\p{L}\p{N} ._/-]+$/u),
    password: z.string().min(1).max(256),
    until: z.string().date(),
    legalBasis: z.string().trim().min(15).max(400),
  })
  .strict();
export const evidenceRequestSchema = z
  .object({
    caseNumber: z
      .string()
      .trim()
      .min(3)
      .max(100)
      .regex(/^[\p{L}\p{N} ._/-]+$/u),
    from: z.string().date(),
    through: z.string().date(),
    password: z.string().min(1).max(256),
    scope: z.enum(['profile', 'messages', 'profile_and_messages']),
  })
  .strict()
  .refine(
    (v) => v.from <= v.through && Date.parse(v.through) - Date.parse(v.from) <= 365 * 86400000,
    { message: 'Geçerli bir tarih aralığı seçin.' },
  );
export type ClosureRequest = z.infer<typeof requestClosureSchema>;
export type ClosureStatus = z.infer<typeof closureStatusSchema>;
export type ClosureQueue = z.infer<typeof closureQueueSchema>;
export type EvidenceRequest = z.infer<typeof evidenceRequestSchema>;
