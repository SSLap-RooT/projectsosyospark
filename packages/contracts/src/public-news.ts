import { z } from 'zod';
import { editorialCategorySchema } from './editorial-news.js';

export const publicNewsSlugSchema = z
  .string()
  .min(1)
  .max(180)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const timestamp = z.string().datetime();
export const publicNewsQuerySchema = z
  .object({
    province: z
      .string()
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    category: editorialCategorySchema.optional(),
    publisher: z.string().min(1).max(40).optional(),
    before: timestamp.optional(),
    beforeSlug: publicNewsSlugSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine((value) => Boolean(value.before) === Boolean(value.beforeSlug));

export const publicNewsCardSchema = z.object({
  slug: publicNewsSlugSchema,
  title: z.string(),
  summary: z.string(),
  category: editorialCategorySchema,
  provinceSlug: z.string(),
  provinceName: z.string(),
  districtName: z.string().nullable(),
  sourceName: z.string(),
  sourceUrl: z.string().url().nullable(),
  imageUrl: z.string().nullable(),
  imageGenerated: z.boolean().optional(),
  publisherUsername: z.string().nullable().optional(),
  publisherDisplayName: z.string().nullable().optional(),
  publishedAt: timestamp,
  updatedAt: timestamp,
});

export const publicNewsListSchema = z.object({
  entries: z.array(publicNewsCardSchema),
  next: z.object({ before: timestamp, beforeSlug: publicNewsSlugSchema }).nullable(),
});

export const publicNewsArticleSchema = publicNewsCardSchema.extend({
  body: z.string(),
  media: z.array(z.object({ url: z.string(), type: z.enum(['image', 'video']) })),
});

export const publicNewsSitemapPageSize = 1000;
export const publicNewsSitemapMonthSchema = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);
export const publicNewsSitemapPageSchema = z.coerce.number().int().min(1).max(50000);
export const publicNewsSitemapIndexSchema = z.array(
  z.object({
    month: publicNewsSitemapMonthSchema,
    pages: publicNewsSitemapPageSchema,
  }),
);
export const publicNewsSitemapEntriesSchema = z.array(
  publicNewsCardSchema.pick({ slug: true, title: true, publishedAt: true, updatedAt: true }),
);

export type PublicNewsQuery = z.infer<typeof publicNewsQuerySchema>;
export type PublicNewsCard = z.infer<typeof publicNewsCardSchema>;
export type PublicNewsArticle = z.infer<typeof publicNewsArticleSchema>;
