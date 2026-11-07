import { describe, expect, it } from 'vitest';
import type { ApiEnv } from '@sosyospark/config';
import { RateLimitService } from './rate-limit.service.js';
import { AuthHttpException } from './auth.errors.js';

/**
 * `RateLimitService` istemciyi kendi kurar; testte gerçek Redis'e bağlanmadan
 * davranışı sınamak için istemci taklit edilir. Taklit, ioredis'in ilgili
 * sözleşmesini birebir uygular: hazır değilken ikinci `connect()` çağrısı
 * `Redis is already connecting/connected` ile reddedilir.
 */
type FakeRedis = {
  status: string;
  connect: () => Promise<void>;
  incr: () => Promise<number>;
  expire: () => Promise<number>;
  once: (event: string, handler: () => void) => void;
  off: (event: string, handler: () => void) => void;
  emit: (event: string) => void;
};

function fakeRedis(overrides: Partial<FakeRedis> = {}): FakeRedis & { connectCalls: number } {
  const listeners = new Map<string, Set<() => void>>();
  const fake = {
    status: 'wait',
    connectCalls: 0,
    async connect() {
      if (fake.status !== 'wait' && fake.status !== 'end') {
        throw new Error('Redis is already connecting/connected');
      }
      fake.connectCalls += 1;
      fake.status = 'connecting';
      // İki çağıranın da `connect()` noktasına ulaşmasına izin ver.
      await Promise.resolve();
      fake.status = 'ready';
      fake.emit('ready');
    },
    async incr() {
      return 1;
    },
    async expire() {
      return 1;
    },
    once(event: string, handler: () => void) {
      const set = listeners.get(event) ?? new Set();
      set.add(handler);
      listeners.set(event, set);
    },
    off(event: string, handler: () => void) {
      listeners.get(event)?.delete(handler);
    },
    emit(event: string) {
      for (const handler of [...(listeners.get(event) ?? [])]) handler();
    },
    ...overrides,
  };
  return fake;
}

function serviceWith(fake: FakeRedis): RateLimitService {
  const service = new RateLimitService({
    REDIS_HOST: '127.0.0.1',
    REDIS_PORT: 6379,
    REDIS_PASSWORD: 'test-password',
    AUTH_RATE_LIMIT_REGISTER_IP_MAX: 10,
    AUTH_RATE_LIMIT_REGISTER_IP_WINDOW_SECONDS: 600,
    AUTH_RATE_LIMIT_LOGIN_IP_MAX: 10,
    AUTH_RATE_LIMIT_LOGIN_IP_WINDOW_SECONDS: 600,
    AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: 10,
    AUTH_RATE_LIMIT_LOGIN_ACCOUNT_WINDOW_SECONDS: 600,
    AUTH_RATE_LIMIT_CHANGE_PASSWORD_MAX: 10,
    AUTH_RATE_LIMIT_CHANGE_PASSWORD_WINDOW_SECONDS: 600,
    AUTH_RATE_LIMIT_PASSWORD_RESET_IP_MAX: 10,
    AUTH_RATE_LIMIT_PASSWORD_RESET_IP_WINDOW_SECONDS: 600,
  } as unknown as ApiEnv);
  (service as unknown as { redis: FakeRedis }).redis = fake;
  return service;
}

describe('RateLimitService connection handling', () => {
  it('connects once for concurrent callers instead of rejecting the loser', async () => {
    // Hata buydu: iki istek birlikte gelince ikincisi bağlantı reddi alıp
    // 429'a düşüyordu.
    const fake = fakeRedis();
    const service = serviceWith(fake);

    await expect(
      Promise.all([
        service.assertRegisterIp('203.0.113.1'),
        service.assertRegisterIp('203.0.113.2'),
      ]),
    ).resolves.toBeDefined();

    expect(fake.connectCalls).toBe(1);
  });

  it('waits for a reconnect the client already owns', async () => {
    // Bağlantı koptuğunda ioredis kendi yeniden bağlanmasını yürütür; bu sırada
    // `connect()` çağrılırsa reddedilir. Beklenmeli, çağrılmamalı.
    const fake = fakeRedis({ status: 'reconnecting' });
    const service = serviceWith(fake);
    const pending = service.assertRegisterIp('203.0.113.3');

    // `connect()` hiç çağrılmadı; kurulumun bitmesi bekleniyor.
    await Promise.resolve();
    fake.status = 'ready';
    fake.emit('ready');

    await expect(pending).resolves.toBeUndefined();
    expect(fake.connectCalls).toBe(0);
  });

  it('keeps failing closed with RATE_LIMITED when the connection never becomes ready', async () => {
    const fake = fakeRedis({ status: 'reconnecting' });
    const service = serviceWith(fake);

    const error = await service.assertRegisterIp('203.0.113.4').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AuthHttpException);
    expect((error as AuthHttpException).errorCode).toBe('RATE_LIMITED');
  });
});
