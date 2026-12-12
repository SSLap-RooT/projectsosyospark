import { expect, it } from 'vitest';
import { playStoreEnvSchema } from './play-store.js';
it('keeps Google Play opt-in and requires server credentials and explicit test-account identities', () => {
  expect(playStoreEnvSchema.parse({})).toEqual({
    MOBILE_PLAY_ENABLED: false,
    MOBILE_PLAY_TEST_ONLY: true,
    GOOGLE_PLAY_TEST_USER_IDS: [],
  });
  expect(playStoreEnvSchema.safeParse({ GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: '' }).success).toBe(true);
  expect(playStoreEnvSchema.safeParse({ MOBILE_PLAY_ENABLED: 'true' }).success).toBe(false);
  expect(
    playStoreEnvSchema.safeParse({ GOOGLE_PLAY_TEST_USER_IDS: 'someone@example.com' }).success,
  ).toBe(false);
  expect(
    playStoreEnvSchema.parse({
      MOBILE_PLAY_ENABLED: 'true',
      GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: '/private/play.json',
    }).MOBILE_PLAY_ENABLED,
  ).toBe(true);
});
