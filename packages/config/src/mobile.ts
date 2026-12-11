import { z } from 'zod';
import { loadEnv } from './load.js';

// Separate from ApiEnv: unchanged installations keep all native services disabled.
export const mobileEnvSchema = z
  .object({
    MOBILE_API_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    MOBILE_PUSH_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    FCM_PROJECT_ID: z
      .string()
      .regex(/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/)
      .optional(),
    FCM_SERVICE_ACCOUNT_FILE: z.string().startsWith('/').optional(),
    MOBILE_TURNSTILE_SITE_KEY: z
      .string()
      .regex(/^[A-Za-z0-9_-]{3,200}$/)
      .optional(),
  })
  .superRefine((env, ctx) => {
    if (
      env.MOBILE_PUSH_ENABLED &&
      (!env.MOBILE_API_ENABLED || !env.FCM_PROJECT_ID || !env.FCM_SERVICE_ACCOUNT_FILE)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Push requires MOBILE_API_ENABLED, FCM_PROJECT_ID and FCM_SERVICE_ACCOUNT_FILE',
      });
    }
  });

export type MobileEnv = z.infer<typeof mobileEnvSchema>;

export function loadMobileEnv(source?: NodeJS.ProcessEnv): MobileEnv {
  return loadEnv(mobileEnvSchema, 'mobile', source);
}
