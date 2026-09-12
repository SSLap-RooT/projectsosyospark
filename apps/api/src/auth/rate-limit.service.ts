import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { buildRedisUrl } from '@sosyospark/config';
import { Redis } from 'ioredis';
import { API_ENV } from '../tokens.js';
import { AuthHttpException, rateLimited } from './auth.errors.js';
import { sha256Hex } from './lib/session-token.js';

@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {
    this.redis = new Redis(buildRedisUrl(env), {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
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

  private async consume(key: string, max: number, windowSeconds: number): Promise<void> {
    try {
      if (this.redis.status !== 'ready') {
        await this.redis.connect();
      }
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
      throw rateLimited();
    }
  }
}
