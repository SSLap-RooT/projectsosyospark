import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseClient } from '@sosyospark/database';
import { MobileEnabledGuard, registerDeviceSchema } from './mobile.controller.js';
import { MobilePushService } from './mobile-push.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { MobileStoreService } from './store.service.js';

describe('native feature isolation', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('does no database or Google work in the existing web environment', async () => {
    vi.stubEnv('MOBILE_API_ENABLED', 'false');
    vi.stubEnv('MOBILE_PUSH_ENABLED', 'false');
    vi.stubEnv('MOBILE_PLAY_ENABLED', 'false');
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
    const store = new MobileStoreService(database, {} as never, {} as never);
    store.onModuleInit();
    expect(store.catalog()).toEqual({ enabled: false, products: [] });
    await store.onModuleDestroy();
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
  it('keeps Play rollout closed to accounts outside the explicit test audience', async () => {
    vi.stubEnv('MOBILE_API_ENABLED', 'true');
    vi.stubEnv('MOBILE_PLAY_ENABLED', 'true');
    vi.stubEnv('MOBILE_PLAY_TEST_ONLY', 'true');
    vi.stubEnv('GOOGLE_PLAY_SERVICE_ACCOUNT_FILE', '/not-accessed.json');
    const allowed = 'e001b61f-190a-4621-b981-7962b3b04000';
    vi.stubEnv('GOOGLE_PLAY_TEST_USER_IDS', allowed);
    const database = { sql: vi.fn() } as unknown as DatabaseClient;
    const store = new MobileStoreService(database, {} as never, {} as never);
    expect(store.catalog(allowed).enabled).toBe(true);
    expect(store.catalog('another-account').enabled).toBe(false);
    await expect(store.prepare('another-account', { product: 'premium_monthly' })).rejects.toThrow(
      'STORE_NOT_ENABLED',
    );
    expect(database.sql).not.toHaveBeenCalled();
  });
});
