import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);

const FINANCE_ENCRYPTION_KEY_DEVELOPMENT_DEFAULT = 'development-finance-envelope-key-change-me';

export const nodeEnvSchema = z.enum(['development', 'test', 'production']);

export const commonEnvSchema = z.object({
  NODE_ENV: nodeEnvSchema.default('development'),
  APP_NAME: nonEmpty.default('SosyoSpark'),
  APP_VERSION: nonEmpty.default('0.1.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export const webEnvSchema = commonEnvSchema.extend({
  WEB_HOST: nonEmpty.default('127.0.0.1'),
  WEB_PORT: z.coerce.number().int().positive().default(3000),
  NEXT_PUBLIC_APP_ENV: nodeEnvSchema.default('development'),
  API_INTERNAL_URL: z.string().url().default('http://127.0.0.1:4000'),
});

export const databaseEnvSchema = z.object({
  POSTGRES_HOST: nonEmpty.default('127.0.0.1'),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: nonEmpty.default('sosyospark'),
  POSTGRES_USER: nonEmpty.default('sosyospark'),
  POSTGRES_PASSWORD: nonEmpty,
  DATABASE_URL: z.string().url().optional(),
});

export const redisEnvSchema = z.object({
  REDIS_HOST: nonEmpty.default('127.0.0.1'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: nonEmpty,
  REDIS_URL: z.string().url().optional(),
});

export const objectStorageEnvSchema = z.object({
  MINIO_ENDPOINT: nonEmpty.default('127.0.0.1'),
  MINIO_PORT: z.coerce.number().int().positive().default(9000),
  MINIO_CONSOLE_PORT: z.coerce.number().int().positive().default(9001),
  MINIO_ACCESS_KEY: nonEmpty,
  MINIO_SECRET_KEY: nonEmpty.min(8),
  MINIO_BUCKET: nonEmpty.default('sosyospark'),
  MINIO_USE_SSL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  MINIO_REGION: nonEmpty.default('us-east-1'),
});

export const mailEnvSchema = z.object({
  MAIL_HOST: nonEmpty.default('127.0.0.1'),
  MAIL_SMTP_PORT: z.coerce.number().int().positive().default(1025),
  MAIL_UI_PORT: z.coerce.number().int().positive().default(8025),
  MAIL_FROM: z.string().email().default('noreply@sosyospark.local'),
  RESEND_API_KEY: nonEmpty.optional(),
  RESEND_FROM_EMAIL: z.string().email().default('noreply@mail.sosyospark.com'),
});

const boolFromEnv = z.enum(['true', 'false']).transform((v) => v === 'true');

export const authEnvSchema = z.object({
  APP_ORIGIN: z.string().url().default('http://127.0.0.1:3000'),
  SESSION_SECRET: nonEmpty.min(32),
  SESSION_ABSOLUTE_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(60 * 60 * 24 * 30),
  SESSION_IDLE_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(60 * 60 * 24 * 7),
  SESSION_LAST_SEEN_THROTTLE_SECONDS: z.coerce.number().int().nonnegative().default(60),
  SESSION_COOKIE_SECURE: boolFromEnv.optional(),
  PASSWORD_ARGON2_MEMORY_KIB: z.coerce.number().int().positive().default(19_456),
  PASSWORD_ARGON2_TIME_COST: z.coerce.number().int().positive().default(2),
  PASSWORD_ARGON2_PARALLELISM: z.coerce.number().int().positive().default(1),
  AUTH_RATE_LIMIT_REGISTER_IP_MAX: z.coerce.number().int().positive().default(10),
  AUTH_RATE_LIMIT_REGISTER_IP_WINDOW_SECONDS: z.coerce.number().int().positive().default(3600),
  AUTH_RATE_LIMIT_LOGIN_IP_MAX: z.coerce.number().int().positive().default(20),
  AUTH_RATE_LIMIT_LOGIN_IP_WINDOW_SECONDS: z.coerce.number().int().positive().default(900),
  AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: z.coerce.number().int().positive().default(10),
  AUTH_RATE_LIMIT_LOGIN_ACCOUNT_WINDOW_SECONDS: z.coerce.number().int().positive().default(900),
  AUTH_RATE_LIMIT_CHANGE_PASSWORD_MAX: z.coerce.number().int().positive().default(5),
  AUTH_RATE_LIMIT_CHANGE_PASSWORD_WINDOW_SECONDS: z.coerce.number().int().positive().default(900),
  AUTH_RATE_LIMIT_PASSWORD_RESET_IP_MAX: z.coerce.number().int().positive().default(5),
  AUTH_RATE_LIMIT_PASSWORD_RESET_IP_WINDOW_SECONDS: z.coerce.number().int().positive().default(900),
  /** Cloudflare Turnstile gizli anahtarı. Boşsa captcha doğrulaması atlanır (yalnızca geliştirme). */
  TURNSTILE_SECRET_KEY: z.string().trim().optional(),
  TERMS_DOCUMENT_VERSION: nonEmpty.default('1.0.0'),
  PRIVACY_DOCUMENT_VERSION: nonEmpty.default('1.0.0'),
});

export const apiEnvSchema = commonEnvSchema
  .merge(databaseEnvSchema)
  .merge(redisEnvSchema)
  .merge(objectStorageEnvSchema)
  .merge(mailEnvSchema)
  .merge(authEnvSchema)
  .extend({
    API_HOST: nonEmpty.default('127.0.0.1'),
    API_PORT: z.coerce.number().int().positive().default(4000),
    API_REQUEST_BODY_LIMIT: nonEmpty.default('1mb'),
    CORS_ORIGIN: nonEmpty.default('http://127.0.0.1:3000'),
    // Raw ceiling for an image upload. Images are always re-encoded to a small
    // WebP, so the source may be far larger than the stored result; this only
    // bounds what the process has to hold in memory.
    POST_MEDIA_MAX_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(64 * 1024 * 1024)
      .default(50 * 1024 * 1024),
    ORGANIZATION_DOCUMENT_MAX_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(20 * 1024 * 1024)
      .default(10 * 1024 * 1024),
    FINANCE_ENCRYPTION_KEY: nonEmpty.min(32).default(FINANCE_ENCRYPTION_KEY_DEVELOPMENT_DEFAULT),
    FINANCE_BANK_IBAN: z.string().trim().default(''),
    FINANCE_BANK_ACCOUNT_NAME: z.string().trim().default(''),
    FINANCE_BANK_NAME: z.string().trim().default(''),
    IYZICO_API_KEY: nonEmpty.optional(),
    IYZICO_SECRET_KEY: nonEmpty.optional(),
    IYZICO_BASE_URL: z.string().url().optional(),
    NEWS_AI_ENCRYPTION_KEY: nonEmpty.min(32).optional(),
    NEWS_AI_TRUSTED_PRIVATE_ENDPOINTS: z.string().trim().default(''),
    NEWS_IMPORT_HOSTS: z.string().trim().default(''),
    CDN_BASE_URL: z
      .string()
      .trim()
      .url()
      .optional()
      .transform((value) => (value ? value.replace(/\/+$/, '') : undefined)),
    // Raw ceiling for a video upload, before server-side transcoding. Both
    // surfaces share the same 50 MiB cap so mobile recordings fit.
    STORY_VIDEO_MAX_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(128 * 1024 * 1024)
      .default(50 * 1024 * 1024),
    POST_VIDEO_MAX_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(128 * 1024 * 1024)
      .default(50 * 1024 * 1024),
    STORY_VIDEO_MAX_SECONDS: z.coerce.number().int().positive().default(15),
    POST_VIDEO_MAX_SECONDS: z.coerce.number().int().positive().default(180),
  })
  .superRefine((env, ctx) => {
    if (env.SESSION_IDLE_TTL_SECONDS > env.SESSION_ABSOLUTE_TTL_SECONDS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_IDLE_TTL_SECONDS'],
        message: 'SESSION_IDLE_TTL_SECONDS must be <= SESSION_ABSOLUTE_TTL_SECONDS',
      });
    }
    if (env.NODE_ENV === 'production' && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RESEND_API_KEY'],
        message: 'RESEND_API_KEY is required in production',
      });
    }
    if (
      env.NODE_ENV === 'production' &&
      env.FINANCE_ENCRYPTION_KEY === FINANCE_ENCRYPTION_KEY_DEVELOPMENT_DEFAULT
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['FINANCE_ENCRYPTION_KEY'],
        message: 'FINANCE_ENCRYPTION_KEY must be set to a strong secret in production',
      });
    }
    const iyzicoValues = [env.IYZICO_API_KEY, env.IYZICO_SECRET_KEY, env.IYZICO_BASE_URL];
    if (iyzicoValues.some(Boolean) && !iyzicoValues.every(Boolean)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IYZICO_API_KEY'],
        message: 'IYZICO_API_KEY, IYZICO_SECRET_KEY and IYZICO_BASE_URL must be set together',
      });
    }
    if (
      env.IYZICO_BASE_URL &&
      !['https://sandbox-api.iyzipay.com', 'https://api.iyzipay.com'].includes(
        new URL(env.IYZICO_BASE_URL).origin,
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IYZICO_BASE_URL'],
        message: 'IYZICO_BASE_URL must be an official iyzico API origin',
      });
    }
    // Denetim BULGU-03: anahtar yoksa captcha doğrulaması tamamen atlanır ve
    // hostname bağlaması yapılmaz. Üretimde ikisi de zorunludur; aksi hâlde
    // bot koruması sessizce devre dışı kalır.
    if (env.NODE_ENV === 'production' && !env.TURNSTILE_SECRET_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TURNSTILE_SECRET_KEY'],
        message: 'TURNSTILE_SECRET_KEY is required in production',
      });
    }
    const appOrigin = new URL(env.APP_ORIGIN);
    if (
      env.NODE_ENV === 'production' &&
      (appOrigin.protocol !== 'https:' ||
        appOrigin.hostname === 'localhost' ||
        appOrigin.hostname === '127.0.0.1')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['APP_ORIGIN'],
        message: 'APP_ORIGIN must use a public HTTPS origin in production',
      });
    }
  })
  .transform((env) => ({
    ...env,
    SESSION_COOKIE_SECURE: env.SESSION_COOKIE_SECURE ?? env.NODE_ENV === 'production',
  }));

export const workerEnvSchema = commonEnvSchema
  .merge(redisEnvSchema)
  .merge(databaseEnvSchema.partial())
  .extend({
    WORKER_CONCURRENCY: z.coerce.number().int().positive().default(5),
    REDIS_MAX_RETRIES_PER_REQUEST: z.coerce.number().int().nonnegative().default(3),
  });

export type CommonEnv = z.infer<typeof commonEnvSchema>;
export type WebEnv = z.infer<typeof webEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;
export type ApiEnv = z.infer<typeof apiEnvSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;
export type DatabaseEnv = z.infer<typeof databaseEnvSchema>;
export type RedisEnv = z.infer<typeof redisEnvSchema>;
export type ObjectStorageEnv = z.infer<typeof objectStorageEnvSchema>;
export type MailEnv = z.infer<typeof mailEnvSchema>;
