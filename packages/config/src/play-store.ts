import { z } from 'zod';
import { loadEnv } from './load.js';

export const playStoreEnvSchema = z
  .object({
    MOBILE_PLAY_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    MOBILE_PLAY_TEST_ONLY: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().startsWith('/').optional(),
    ),
    GOOGLE_PLAY_TEST_USER_IDS: z
      .string()
      .default('')
      .transform((value) => value.split(',').filter(Boolean)),
  })
  .superRefine((env, ctx) => {
    if (env.MOBILE_PLAY_ENABLED && !env.GOOGLE_PLAY_SERVICE_ACCOUNT_FILE)
      ctx.addIssue({
        code: 'custom',
        message: 'Google Play credentials are required before enabling purchases',
      });
    if (env.GOOGLE_PLAY_TEST_USER_IDS.some((id) => !z.string().uuid().safeParse(id).success))
      ctx.addIssue({ code: 'custom', message: 'Test accounts must be UUIDs' });
  });
export type PlayStoreEnv = z.infer<typeof playStoreEnvSchema>;
export function loadPlayStoreEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(playStoreEnvSchema, 'play-store', source);
}
