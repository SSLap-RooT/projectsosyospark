import { randomUUID } from 'node:crypto';
import { loginAttemptScript } from './login-attempt.js';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { buildRedisUrl } from '@sosyospark/config';
import { Redis } from 'ioredis';
import { API_ENV } from '../tokens.js';
import { AuthHttpException, rateLimited } from './auth.errors.js';
import { sha256Hex } from './lib/session-token.js';

/**
 * Hazır olmayan bir bağlantıyı beklerken üst sınır. Aşılırsa istek reddedilir
 * (fail-closed); sınırsız beklemek isteği asılı bırakırdı.
 */
const CONNECT_WAIT_MS = 3_000;

@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly redis: Redis;
  /**
   * Sürmekte olan bağlantı kurulumu. `null` iken bağlantı kurulmuyor demektir.
   * Ayrıntı ve gerekçe: `ensureConnected`.
   */
  private connectPromise: Promise<void> | null = null;

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {
    this.redis = new Redis(buildRedisUrl(env), {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
  }

  async securityStore(): Promise<Redis> {
    await this.ensureConnected();
    return this.redis;
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }

  async assertRegisterIp(ip: string | undefined): Promise<void> {
    await this.consume(
      `rl:register:ip:${sha256Hex(ip ?? 'unknown')}`,
      this.env.AUTH_RATE_LIMIT_REGISTER_IP_MAX,
      this.env.AUTH_RATE_LIMIT_REGISTER_IP_WINDOW_SECONDS,
    );
  }

  async assertLoginIp(ip: string | undefined): Promise<void> {
    await this.consume(
      `rl:login:ip:${sha256Hex(ip ?? 'unknown')}`,
      this.env.AUTH_RATE_LIMIT_LOGIN_IP_MAX,
      this.env.AUTH_RATE_LIMIT_LOGIN_IP_WINDOW_SECONDS,
    );
  }

  async beginLogin(normalizedEmail: string) {
    const ticket = randomUUID();
    const account = sha256Hex(normalizedEmail);
    const key = `login:attempts:${account}`;
    const attempt = async (action: 'start' | 'failure' | 'success' | 'cancel') => {
      try {
        const store = await this.securityStore();
        const seconds = await store.eval(
          loginAttemptScript,
          2,
          key,
          `rl:login:acct:${account}`,
          action,
          ticket,
        );
        if (typeof seconds !== 'number' || seconds < 0) throw rateLimited();
        if (seconds > 0)
          throw new AuthHttpException('RATE_LIMITED', 429, 'Login temporarily limited', {
            retryAfter: [String(seconds)],
          });
      } catch (error) {
        throw error instanceof AuthHttpException ? error : rateLimited();
      }
    };
    await attempt('start');
    return attempt;
  }

  async assertLoginAccount(normalizedEmail: string): Promise<void> {
    await this.consume(
      `rl:login:acct:${sha256Hex(normalizedEmail)}`,
      this.env.AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX,
      this.env.AUTH_RATE_LIMIT_LOGIN_ACCOUNT_WINDOW_SECONDS,
    );
  }

  async assertChangePassword(userId: string): Promise<void> {
    await this.consume(
      `rl:chpwd:user:${userId}`,
      this.env.AUTH_RATE_LIMIT_CHANGE_PASSWORD_MAX,
      this.env.AUTH_RATE_LIMIT_CHANGE_PASSWORD_WINDOW_SECONDS,
    );
  }

  async assertPasswordResetIp(ip: string | undefined): Promise<void> {
    await this.consume(
      `rl:password-reset:ip:${sha256Hex(ip ?? 'unknown')}`,
      this.env.AUTH_RATE_LIMIT_PASSWORD_RESET_IP_MAX,
      this.env.AUTH_RATE_LIMIT_PASSWORD_RESET_IP_WINDOW_SECONDS,
    );
  }

  async assertUserAction(
    userId: string,
    action: string,
    max: number,
    windowSeconds: number,
  ): Promise<void> {
    await this.consume(`rl:${action}:user:${userId}`, max, windowSeconds);
  }

  /**
   * Bağlantının hazır olmasını bekler.
   *
   * `connect()` yalnızca "wait"/"end" durumunda çağrılabilir; ioredis hâlihazırda
   * bağlanıyorken ikinci çağrıyı `Redis is already connecting/connected` ile
   * reddeder. Bu hata `consume`un `catch` bloğuna düşüp **429** olarak
   * döndüğü için, aynı anda gelen iki istekten biri haksız yere "çok fazla
   * deneme" yiyordu (CI'da `auth.integration.test.ts` "21-22. rate limits"
   * testinde beklenen 201 yerine 429 olarak görüldü). Çözüm: kurulum tek bir
   * söz üzerinden paylaşılır, böylece kaç eşzamanlı çağrı olursa olsun
   * `connect()` bir kez çalışır. Yeniden bağlanma zaten ioredis'in elindeyse
   * `connect()` çağrılmaz, var olan kurulumun bitmesi beklenir.
   */
  private async ensureConnected(): Promise<void> {
    if (this.redis.status === 'ready') return;

    this.connectPromise ??= this.connectOnce();
    await this.connectPromise;
  }

  private async connectOnce(): Promise<void> {
    try {
      if (this.redis.status === 'wait' || this.redis.status === 'end') {
        await this.redis.connect();
        return;
      }
      // 'connecting' / 'connect' / 'reconnecting' / 'close': kurulumu ioredis
      // yürütüyor, `connect()` burada reddedilirdi.
      await waitForReady(this.redis, CONNECT_WAIT_MS);
    } finally {
      this.connectPromise = null;
    }
  }

  private async consume(key: string, max: number, windowSeconds: number): Promise<void> {
    try {
      await this.ensureConnected();
      const count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.expire(key, windowSeconds);
      }
      if (count > max) {
        throw rateLimited();
      }
    } catch (error) {
      if (error instanceof AuthHttpException) {
        throw error;
      }
      // Bilinçli olarak fail-closed: sınır denetlenemiyorsa istek geçirilmez.
      // Aksi hâlde Redis çöktüğünde hız sınırı tamamen devre dışı kalırdı.
      throw rateLimited();
    }
  }
}

/**
 * Bağlantı `ready` olana kadar bekler; süre dolarsa ya da bağlantı biterse
 * reddeder. `once` ile kurulan dinleyiciler her iki yolda da sökülür, böylece
 * tekrarlanan çağrılar dinleyici biriktirmez.
 */
function waitForReady(redis: Redis, timeoutMs: number): Promise<void> {
  if (redis.status === 'ready') return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    // Bildirimler tanım sırasından bağımsız çalıştığı için `timer` sabiti
    // aşağıda kurulmuş olur; `cleanup` yalnızca kurulumdan sonra çağrılır.
    function cleanup(): void {
      clearTimeout(timer);
      redis.off('ready', onReady);
      redis.off('end', onEnd);
    }
    function onReady(): void {
      cleanup();
      resolve();
    }
    function onEnd(): void {
      cleanup();
      reject(new Error('Redis connection ended before it became ready'));
    }

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Redis connection did not become ready in time'));
    }, timeoutMs);

    redis.once('ready', onReady);
    redis.once('end', onEnd);
  });
}
