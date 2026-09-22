import { z } from 'zod';

export const manualAdInputSchema = z
  .object({
    organizationProfilePublicId: z.string().uuid(),
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(500),
    targetScope: z.enum(['province', 'district']),
    active: z.boolean(),
  })
  .strict();
export const manualAdSchema = manualAdInputSchema.extend({
  publicId: z.string().uuid(),
  organizationName: z.string(),
  imageUrl: z.string().nullable(),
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
    email: z.string().trim().email().max(254),
    subject: z.string().trim().min(3).max(180),
    body: z.string().trim().min(10).max(8000),
  })
  .strict();
export const contactTicketSchema = contactRequestSchema.extend({
  publicId: z.string().uuid(),
  resolved: z.boolean(),
  createdAt: z.string().datetime(),
});
export const contactTicketsResponseSchema = z.object({ tickets: z.array(contactTicketSchema) });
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
export type BroadcastInput = z.infer<typeof broadcastInputSchema>;
export type Broadcast = z.infer<typeof broadcastSchema>;
