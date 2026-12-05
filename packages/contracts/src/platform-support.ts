import { z } from 'zod';
import { adReportMetricsSchema } from './ad-report.js';

const manualAdTargetUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine((value) => value === '' || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value), {
    message: 'TARGET_URL_INVALID',
  })
  .transform((value) => (value === '' ? null : value));

const manualAdInputBaseSchema = z.object({
  organizationProfilePublicId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(500),
  targetScope: z.enum(['province', 'district', 'custom']),
  provinceId: z.string().uuid().nullable().optional(),
  districtId: z.string().uuid().nullable().optional(),
  targetProvinces: z.array(z.string().trim().min(1).max(120)).max(81).default([]),
  targetUrl: manualAdTargetUrlSchema.nullable().optional(),
  active: z.boolean(),
});

export const manualAdInputSchema = manualAdInputBaseSchema.strict().superRefine((value, ctx) => {
  if (value.targetScope !== 'custom' && !value.organizationProfilePublicId && !value.provinceId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'AD_PROVINCE_REQUIRED' });
  }
  if (value.targetScope === 'district' && !value.organizationProfilePublicId && !value.districtId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'AD_DISTRICT_REQUIRED' });
  }
  if (value.targetScope !== 'district' && value.districtId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'AD_DISTRICT_NOT_ALLOWED' });
  }
  if (value.targetScope === 'custom' && value.targetProvinces.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'TARGET_PROVINCES_REQUIRED' });
  }
  if (!value.organizationProfilePublicId && !value.targetUrl) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'AD_DESTINATION_REQUIRED' });
  }
});
export const manualAdSchema = manualAdInputBaseSchema.extend({
  publicId: z.string().uuid(),
  organizationName: z.string(),
  imageUrl: z.string().nullable(),
  regionLabel: z.string().optional(),
  performance: adReportMetricsSchema.optional(),
});
export const manualAdsResponseSchema = z.object({ ads: z.array(manualAdSchema) });
export const adBusinessesResponseSchema = z.object({
  businesses: z.array(
    z.object({
      publicId: z.string().uuid(),
      name: z.string(),
      location: z.string(),
    }),
  ),
});

export const contactRequestSchema = z
  .object({
    topic: z.enum(['support', 'advertising', 'rules', 'other']),
    subject: z.string().trim().min(3).max(180),
    body: z.string().trim().min(10).max(8000),
  })
  .strict();
export const contactCreatedSchema = z.object({ publicId: z.string().uuid() });
export const contactTicketSchema = contactRequestSchema.extend({
  publicId: z.string().uuid(),
  resolved: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  requesterName: z.string(),
});
export const contactTicketsQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  status: z.enum(['open', 'resolved']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const contactTicketsResponseSchema = z.object({
  tickets: z.array(contactTicketSchema),
  nextCursor: z.string().uuid().nullable(),
});
export const contactReplyInputSchema = z
  .object({
    body: z.string().trim().min(1).max(8000),
    idempotencyKey: z.string().uuid(),
  })
  .strict();
export const contactThreadSchema = z.object({
  ticket: contactTicketSchema,
  replies: z.array(
    z.object({
      publicId: z.string().uuid(),
      body: z.string(),
      fromAdmin: z.boolean(),
      createdAt: z.string().datetime(),
    }),
  ),
});
export const resolveContactSchema = z.object({ resolved: z.boolean() }).strict();

export const broadcastInputSchema = z
  .object({
    subject: z.string().trim().min(3).max(180),
    body: z.string().trim().min(3).max(8000),
    idempotencyKey: z.string().uuid(),
    confirmed: z.literal(true),
  })
  .strict();
export const broadcastSchema = z.object({
  publicId: z.string().uuid(),
  subject: z.string(),
  body: z.string(),
  recipientCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export const broadcastsResponseSchema = z.object({
  broadcasts: z.array(broadcastSchema),
  audienceCount: z.number().int().nonnegative(),
});
export type ManualAdInput = z.infer<typeof manualAdInputSchema>;
export type ManualAd = z.infer<typeof manualAdSchema>;
export type ContactRequest = z.infer<typeof contactRequestSchema>;
export type ContactTicket = z.infer<typeof contactTicketSchema>;
export type ContactThread = z.infer<typeof contactThreadSchema>;
export type ContactTicketsQuery = z.infer<typeof contactTicketsQuerySchema>;
export type ContactReplyInput = z.infer<typeof contactReplyInputSchema>;
export type BroadcastInput = z.infer<typeof broadcastInputSchema>;
export type Broadcast = z.infer<typeof broadcastSchema>;
