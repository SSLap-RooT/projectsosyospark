import { z } from 'zod';
import { adDeliveryKindSchema } from './ads.js';

export const manualAdDeliverySchema = z.object({ kind: adDeliveryKindSchema }).strict();

export const adReportMetricsSchema = z.object({
  impressions: z.number().int().nonnegative(),
  clicks: z.number().int().nonnegative(),
  trackingStartedAt: z.string().datetime(),
});

export const advertiserReportRowSchema = adReportMetricsSchema.extend({
  publicId: z.string().uuid(),
  title: z.string(),
  source: z.enum(['manual', 'legacy']),
  status: z.string(),
  endsAt: z.string().datetime().nullable(),
});

export const advertiserReportSchema = z.object({
  ads: z.array(advertiserReportRowSchema),
  generatedAt: z.string().datetime(),
});

export type AdReportMetrics = z.infer<typeof adReportMetricsSchema>;
export type AdvertiserReportRow = z.infer<typeof advertiserReportRowSchema>;
export type AdvertiserReport = z.infer<typeof advertiserReportSchema>;
