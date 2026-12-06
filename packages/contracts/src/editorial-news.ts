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

export const DEFAULT_EDITORIAL_AI_BASE_URL = 'https://openrouter.ai/api/v1';

const modelSlug = z
  .string()
  .trim()
  .max(160)
  .regex(/^[a-z\d][a-z\d_.:-]*(?:\/[a-z\d][a-z\d_.:-]*)*$/i);

const editorialApiKey = z
  .string()
  .trim()
  .min(12)
  .max(512)
  .regex(/^[a-zA-Z\d_-]+$/);

const apiBaseUrl = z
  .string()
  .trim()
  .max(512)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
      );
    } catch {
      return false;
    }
  }, 'EDITORIAL_ENDPOINT_INVALID');
const newsSourceHost = z
  .string()
  .trim()
  .max(2048)
  .transform((value) => {
    if (!/^https?:\/\//i.test(value)) return value;
    try {
      const url = new URL(value);
      return url.username || url.password || url.port ? value : url.hostname;
    } catch {
      return value;
    }
  })
  .pipe(
    z
      .string()
      .toLowerCase()
      .max(253)
      .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/),
  );
const editorialRules = z
  .string()
  .trim()
  .max(4000)
  .refine((rules) => {
    const lines = rules
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    return lines.length <= 20 && lines.every((line) => line.length <= 500);
  }, 'EDITORIAL_RULES_LIMIT');

export const editorialAiSettingsSchema = z.object({
  enabled: z.boolean(),
  hasApiKey: z.boolean(),
  apiBaseUrl: apiBaseUrl.default(DEFAULT_EDITORIAL_AI_BASE_URL),
  textModel: modelSlug,
  imageModel: modelSlug,
  rules: editorialRules,
  publisherUsername: z.string().nullable(),
  sourceHosts: z.array(z.string()),
  version: z.number().int().positive(),
});

export const editorialAiSettingsUpdateSchema = editorialAiSettingsSchema
  .pick({ enabled: true, textModel: true, imageModel: true, rules: true })
  .extend({
    apiKey: editorialApiKey.nullable().optional(),
    apiBaseUrl: apiBaseUrl.optional(),
    publisherUsername: z.string().trim().min(2).max(64).nullable(),
    sourceHosts: z.array(newsSourceHost).max(40),
    expectedVersion: z.number().int().positive(),
  })
  .strict();

export type EditorialAiSettings = z.infer<typeof editorialAiSettingsSchema>;
export type EditorialAiSettingsUpdate = z.infer<typeof editorialAiSettingsUpdateSchema>;

export const editorialModelCatalogRequestSchema = z
  .object({
    apiBaseUrl,
    apiKey: editorialApiKey.optional(),
    expectedVersion: z.number().int().positive(),
    textModel: modelSlug.optional(),
    imageModel: modelSlug.optional(),
  })
  .strict();

export const editorialModelOptionSchema = z.object({
  id: modelSlug,
  name: z.string().min(1).max(160),
});

export const editorialModelCatalogSchema = z.object({
  textModels: z.array(editorialModelOptionSchema).max(3000),
  imageModels: z.array(editorialModelOptionSchema).max(3000),
  selectedTextModel: modelSlug.nullable(),
  selectedImageModel: modelSlug.nullable(),
});

export type EditorialModelCatalogRequest = z.infer<typeof editorialModelCatalogRequestSchema>;
export type EditorialModelCatalog = z.infer<typeof editorialModelCatalogSchema>;
export type EditorialModelOption = z.infer<typeof editorialModelOptionSchema>;

export const editorialAiTestRequestSchema = z
  .object({
    sourceUrl,
    expectedVersion: z.number().int().positive(),
  })
  .strict();

export type EditorialAiTestRequest = z.infer<typeof editorialAiTestRequestSchema>;

export const editorialTextSchema = z.object({
  title: z.string().trim().min(5).max(140),
  summary: z.string().trim().min(20).max(320),
  body: z.string().trim().min(50).max(6000),
});

export const editorialAiTestResultSchema = editorialTextSchema.extend({
  textModel: modelSlug,
  imageModel: modelSlug,
  rulesChecked: z.number().int().nonnegative(),
  imageUrl: z.string().max(2000000).startsWith('data:image/webp;base64,'),
});

export type EditorialAiTestResult = z.infer<typeof editorialAiTestResultSchema>;

export const editorialDiagnosticStageSchema = z.enum(['source', 'text', 'image', 'review']);

export const editorialAiDiagnosticSchema = z.object({
  stage: editorialDiagnosticStageSchema,
  code: z.string().regex(/^EDITORIAL_[A-Z_]+$/),
  providerStatus: z.number().int().min(400).max(599).optional(),
});

export const editorialAiTestResponseSchema = z.union([
  editorialAiTestResultSchema,
  z.object({ error: editorialAiDiagnosticSchema }),
]);

export type EditorialAiDiagnostic = z.infer<typeof editorialAiDiagnosticSchema>;

export const editorialAgentInputSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    sourceUrl: z
      .string()
      .trim()
      .transform((value) => (/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`))
      .pipe(sourceUrl),
    provinceId: uuid,
    districtId: uuid.nullable(),
    publisherUsername: z.string().trim().min(2).max(64),
    category: editorialCategorySchema,
    textModel: modelSlug,
    imageModel: modelSlug,
    rules: editorialRules,
  })
  .strict();

export const editorialAgentUpdateSchema = editorialAgentInputSchema.extend({
  expectedVersion: z.number().int().positive(),
});

export const editorialAgentToggleSchema = z
  .object({
    enabled: z.boolean(),
    agents: z
      .array(z.object({ id: uuid, version: z.number().int().positive() }))
      .min(1)
      .max(1200),
  })
  .strict();

export const editorialAgentSchema = editorialAgentInputSchema.extend({
  id: uuid,
  provinceName: z.string(),
  districtName: z.string().nullable(),
  enabled: z.boolean(),
  activatedAt: dateTime.nullable(),
  lastScanAt: dateTime.nullable(),
  lastPublishedAt: dateTime.nullable(),
  lastResult: z.string().nullable(),
  version: z.number().int().positive(),
});
export const editorialAgentListSchema = z.object({ agents: z.array(editorialAgentSchema) });

export type EditorialAgent = z.infer<typeof editorialAgentSchema>;
export type EditorialAgentInput = z.infer<typeof editorialAgentInputSchema>;
export type EditorialAgentToggle = z.infer<typeof editorialAgentToggleSchema>;

export const editorialArticleSchema = editorialTextSchema.extend({
  publicId: uuid,
  slug: z.string().min(1),
  provinceSlug: z.string().min(1),
  provinceName: z.string().min(1),
  districtName: z.string().nullable().optional(),
  category: editorialCategorySchema,
  sourceName: z.string().min(1).max(160),
  sourceUrl,
  publishedAt: dateTime.nullable(),
  updatedAt: dateTime,
  status: z.enum(['draft', 'published', 'withdrawn']),
  version: z.number().int().positive(),
  imageUrl: z.string().nullable().optional(),
  publisherUsername: z.string().nullable().optional(),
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
