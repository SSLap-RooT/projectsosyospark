import { describe, expect, it } from 'vitest';
import { mobileEnvSchema } from './mobile.js';

describe('native client configuration', () => {
  it('is disabled for an unchanged web environment', () => {
    expect(mobileEnvSchema.parse({})).toEqual({
      MOBILE_API_ENABLED: false,
      MOBILE_PUSH_ENABLED: false,
    });
  });
  it('rejects incomplete push setup', () => {
    expect(mobileEnvSchema.safeParse({ MOBILE_PUSH_ENABLED: 'true' }).success).toBe(false);
    expect(mobileEnvSchema.parse({ MOBILE_API_ENABLED: 'false' }).MOBILE_API_ENABLED).toBe(false);
    expect(
      mobileEnvSchema.parse({
        MOBILE_API_ENABLED: 'true',
        MOBILE_PUSH_ENABLED: 'true',
        FCM_PROJECT_ID: 'sosyospark-mobile',
        FCM_SERVICE_ACCOUNT_FILE: '/etc/sosyospark/fcm.json',
      }).MOBILE_PUSH_ENABLED,
    ).toBe(true);
  });
});
