import { z } from 'zod';

export const editorialCategories = [
  'news',
  'announcements',
  'culture',
  'sports',
  'community',
] as const;
export const editorialCategorySchema = z.enum(editorialCategories);

const sourceUrl = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => value.startsWith('https://'));
const uuid = z.string().uuid();
const dateTime = z.string().datetime();

export const editorialTextSchema = z.object({
  title: z.string().trim().min(5).max(140),
  summary: z.string().trim().min(20).max(320),
  body: z.string().trim().min(50).max(6000),
});

export const editorialArticleSchema = editorialTextSchema.extend({
  publicId: uuid,
  slug: z.string().min(1),
  provinceSlug: z.string().min(1),
  provinceName: z.string().min(1),
  category: editorialCategorySchema,
  sourceName: z.string().min(1).max(160),
  sourceUrl,
  publishedAt: dateTime.nullable(),
  updatedAt: dateTime,
  status: z.enum(['draft', 'published', 'withdrawn']),
  version: z.number().int().positive(),
});

export const editorialImportSchema = z
  .object({
    sourceUrl,
    provinceId: uuid,
    category: editorialCategorySchema,
    publish: z.boolean().default(false),
  })
  .strict();

export const editorialUpdateSchema = editorialTextSchema
  .extend({
    category: editorialCategorySchema,
    status: editorialArticleSchema.shape.status,
    expectedVersion: editorialArticleSchema.shape.version,
  })
  .strict();

export const editorialAdminListSchema = z.object({
  configured: z.boolean(),
  items: z.array(editorialArticleSchema),
  nextCursor: uuid.nullable(),
});

export type EditorialArticle = z.infer<typeof editorialArticleSchema>;
export type EditorialCategory = z.infer<typeof editorialCategorySchema>;
export type EditorialImport = z.infer<typeof editorialImportSchema>;
export type EditorialUpdate = z.infer<typeof editorialUpdateSchema>;
export type EditorialText = z.infer<typeof editorialTextSchema>;
