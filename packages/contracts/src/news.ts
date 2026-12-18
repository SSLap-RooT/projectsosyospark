import { z } from 'zod';
import { editorialCategorySchema } from './editorial-news.js';

export const newsStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'changes_requested',
  'removed',
]);
export const newsSubmissionSchema = z
  .object({
    title: z.string().trim().min(5).max(140),
    body: z.string().trim().max(1800).default(''),
    mediaTokens: z.array(z.string().uuid()).min(1).max(4),
    originalMediaConfirmed: z.literal(true),
    publicArchive: z.boolean().optional(),
    category: editorialCategorySchema.optional(),
    expectedRevision: z.number().int().positive().optional(),
  })
  .strict()
  .refine((v) => new Set(v.mediaTokens).size === v.mediaTokens.length, {
    message: 'Duplicate media tokens',
    path: ['mediaTokens'],
  });
export const newsDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'request_changes', 'remove']),
    reason: z.string().trim().min(5).max(1000),
    expectedRevision: z.number().int().positive(),
  })
  .strict();
export const reporterDecisionSchema = z
  .object({
    action: z.enum(['revoke', 'reinstate']),
    reason: z.string().trim().min(5).max(1000),
  })
  .strict();
export const newsListQuerySchema = z
  .object({
    cursor: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    status: newsStatusSchema.optional(),
  })
  .strict();
export const newsEligibilitySchema = z.object({
  provinceId: z.string().uuid(),
  provinceName: z.string(),
  submissionsToday: z.number().int().nonnegative(),
  dailyLimit: z.literal(2),
  unlimited: z.boolean().optional(),
  approvedCount: z.number().int().nonnegative(),
  reporterThreshold: z.literal(10),
  reporterStatus: z.enum(['none', 'active', 'revoked']),
});
export const newsMediaSchema = z.object({
  token: z.string().uuid(),
  mediaType: z.enum(['image', 'video']),
  url: z.string(),
  hasAudio: z.boolean().nullable(),
});
export const newsItemSchema = z.object({
  reviewable: z.boolean().optional(),
  approvalOnly: z.boolean().optional(),
  publicId: z.string().uuid(),
  postPublicId: z.string().uuid().nullable(),
  authorUserId: z.string().uuid(),
  username: z.string(),
  provinceId: z.string().uuid(),
  provinceName: z.string(),
  districtName: z.string(),
  status: newsStatusSchema,
  revision: z.number().int().positive(),
  title: z.string(),
  body: z.string(),
  reason: z.string().nullable(),
  createdAt: z.string().datetime(),
  publishedRevision: z.number().int().nullable(),
  publicArchive: z.boolean().optional(),
  category: editorialCategorySchema.optional(),
  media: z.array(newsMediaSchema),
});
export const newsListSchema = z.object({
  items: z.array(newsItemSchema),
  nextCursor: z.string().uuid().nullable(),
});
export const newsHistorySchema = z.object({
  events: z.array(
    z.object({
      action: z.string(),
      reason: z.string().nullable(),
      revision: z.number().int().nullable(),
      actorUsername: z.string().nullable(),
      createdAt: z.string().datetime(),
    }),
  ),
});
// Published posts keep their existing title + blank line + body representation for older clients.
export function newsPostParts(text: string | null | undefined, title?: string) {
  const full = (text ?? '').trim();
  if (title && (full === title || full.startsWith(title + '\n\n')))
    return { title, body: full.slice(title.length).trimStart() };
  const boundary = full.search(/\r?\n\r?\n/);
  return boundary < 0
    ? { title: full, body: '' }
    : { title: full.slice(0, boundary), body: full.slice(boundary).trimStart() };
}

export const newsPostMetadataSchema = z.object({
  title: z.string().optional(),
  publicId: z.string().uuid(),
  provinceName: z.string(),
  isReporter: z.boolean(),
  publicSlug: z.string().optional(),
  editorialSlug: z.string().optional(),
  imageGenerated: z.boolean().optional(),
});
export const reporterListQuerySchema = z
  .object({
    offset: z.coerce.number().int().min(0).max(1000000).default(0),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    search: z.string().trim().max(80).default(''),
  })
  .strict();
export const reporterListSchema = z.object({
  reporters: z.array(
    z.object({
      userId: z.string().uuid(),
      provinceId: z.string().uuid(),
      username: z.string(),
      provinceName: z.string(),
      status: z.enum(['active', 'revoked']),
    }),
  ),
  nextOffset: z.number().int().nonnegative().nullable(),
});
export type ReporterListQuery = z.infer<typeof reporterListQuerySchema>;
export type NewsSubmission = z.infer<typeof newsSubmissionSchema>;
export type NewsDecision = z.infer<typeof newsDecisionSchema>;
export type ReporterDecision = z.infer<typeof reporterDecisionSchema>;
export type NewsItem = z.infer<typeof newsItemSchema>;
export type NewsEligibility = z.infer<typeof newsEligibilitySchema>;
export type NewsListQuery = z.infer<typeof newsListQuerySchema>;
export type NewsPostMetadata = z.infer<typeof newsPostMetadataSchema>;
