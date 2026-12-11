import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseClient } from '@sosyospark/database';
import { MobileEnabledGuard, registerDeviceSchema } from './mobile.controller.js';
import { MobilePushService } from './mobile-push.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

describe('native feature isolation', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('does no database or Google work in the existing web environment', async () => {
    vi.stubEnv('MOBILE_API_ENABLED', 'false');
    vi.stubEnv('MOBILE_PUSH_ENABLED', 'false');
    const database = {
      sql: vi.fn(() => {
        throw new Error('must not query');
      }),
    } as unknown as DatabaseClient;
    const realtime = new RealtimeService();
    const observe = vi.spyOn(realtime, 'observe');
    const push = new MobilePushService(database, realtime);
    push.onModuleInit();
    await push.onModuleDestroy();
    expect(database.sql).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
    expect(() => new MobileEnabledGuard().canActivate({} as never)).toThrow();
  });
  it('only accepts an Android device token and an installation UUID', () => {
    expect(
      registerDeviceSchema.safeParse({
        platform: 'android',
        token: 'token-with-enough-length',
        installationId: 'e001b61f-190a-4621-b981-7962b3b04000',
        enabled: true,
      }).success,
    ).toBe(true);
    expect(
      registerDeviceSchema.safeParse({
        platform: 'ios',
        token: 'short',
        installationId: 'bad',
        enabled: true,
      }).success,
    ).toBe(false);
  });
});
