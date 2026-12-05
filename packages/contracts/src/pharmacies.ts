import { z } from 'zod';

const dateTime = z.string().datetime({ offset: true });

export const pharmacyListingSchema = z.object({
  status: z.enum(['ok', 'official_empty', 'pending']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fetchedAt: dateTime.nullable(),
  truncated: z.boolean(),
  pharmacies: z
    .array(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1).max(250),
        address: z.string().trim().max(800).nullable(),
        district: z.string().trim().min(1).max(100),
        phone: z.string().trim().max(100).nullable(),
        phoneE164: z
          .string()
          .regex(/^\+90\d{10}$/)
          .nullable(),
        dutyStart: dateTime.nullable(),
        dutyEnd: dateTime.nullable(),
      }),
    )
    .max(200),
});

export type PharmacyListing = z.infer<typeof pharmacyListingSchema>;
