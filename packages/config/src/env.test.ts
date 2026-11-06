import { describe, expect, it } from 'vitest';
import {
  EnvValidationError,
  buildDatabaseUrl,
  buildRedisUrl,
  loadApiEnv,
  loadCommonEnv,
  loadDatabaseEnv,
  loadWebEnv,
} from './index.js';

const baseSecrets = {
  POSTGRES_PASSWORD: 'test-postgres-password',
  REDIS_PASSWORD: 'test-redis-password',
  MINIO_ACCESS_KEY: 'testminio',
  MINIO_SECRET_KEY: 'testminiosecret',
  SESSION_SECRET: 'test-session-secret-at-least-32-chars-long',
  APP_ORIGIN: 'http://127.0.0.1:3000',
  SESSION_COOKIE_SECURE: 'false',
  FINANCE_ENCRYPTION_KEY: 'test-finance-envelope-key-at-least-32-chars',
};

describe('environment validation', () => {
  it('loads common env with defaults', () => {
    const env = loadCommonEnv({ NODE_ENV: 'test' });
    expect(env.NODE_ENV).toBe('test');
    expect(env.APP_NAME).toBe('SosyoSpark');
  });

  it('fails fast on missing database password', () => {
    expect(() => loadDatabaseEnv({ POSTGRES_USER: 'sosyospark' })).toThrow(EnvValidationError);
  });

  it('loads web env', () => {
    const env = loadWebEnv({
      NODE_ENV: 'development',
      WEB_PORT: '3000',
      API_INTERNAL_URL: 'http://127.0.0.1:4000',
    });
    expect(env.WEB_PORT).toBe(3000);
    expect(env.API_INTERNAL_URL).toBe('http://127.0.0.1:4000');
  });

  it('loads api env when all required values are present', () => {
    const env = loadApiEnv({
      NODE_ENV: 'test',
      ...baseSecrets,
    });
    expect(env.API_PORT).toBe(4000);
    expect(env.POSTGRES_DB).toBe('sosyospark');
    expect(env.MINIO_USE_SSL).toBe(false);
  });

  it('requires a complete iyzico configuration and an official API origin', () => {
    expect(() =>
      loadApiEnv({
        NODE_ENV: 'test',
        ...baseSecrets,
        IYZICO_API_KEY: 'api-key',
      }),
    ).toThrow(EnvValidationError);
    expect(() =>
      loadApiEnv({
        NODE_ENV: 'test',
        ...baseSecrets,
        IYZICO_API_KEY: 'api-key',
        IYZICO_SECRET_KEY: 'secret-key',
        IYZICO_BASE_URL: 'https://example.com',
      }),
    ).toThrow(EnvValidationError);
    expect(
      loadApiEnv({
        NODE_ENV: 'test',
        ...baseSecrets,
        IYZICO_API_KEY: 'api-key',
        IYZICO_SECRET_KEY: 'secret-key',
        IYZICO_BASE_URL: 'https://sandbox-api.iyzipay.com',
      }).IYZICO_BASE_URL,
    ).toBe('https://sandbox-api.iyzipay.com');
  });

  it('requires Resend and a public HTTPS origin in production', () => {
    expect(() =>
      loadApiEnv({
        ...baseSecrets,
        NODE_ENV: 'production',
      }),
    ).toThrow(EnvValidationError);
    expect(
      loadApiEnv({
        ...baseSecrets,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://sosyospark.com',
        RESEND_API_KEY: 'test-resend-key',
        TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
      }).RESEND_FROM_EMAIL,
    ).toBe('noreply@mail.sosyospark.com');
  });

  it('requires a Turnstile secret in production so registration cannot ship unprotected', () => {
    expect(() =>
      loadApiEnv({
        ...baseSecrets,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://sosyospark.com',
        RESEND_API_KEY: 'test-resend-key',
      }),
    ).toThrow(EnvValidationError);

    expect(
      loadApiEnv({
        ...baseSecrets,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://sosyospark.com',
        RESEND_API_KEY: 'test-resend-key',
        TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
      }).TURNSTILE_SECRET_KEY,
    ).toBe('test-turnstile-secret');
  });

  it('rejects the development finance key in production', () => {
    expect(() =>
      loadApiEnv({
        ...baseSecrets,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://sosyospark.com',
        RESEND_API_KEY: 'test-resend-key',
        TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
        FINANCE_ENCRYPTION_KEY: 'development-finance-envelope-key-change-me',
      }),
    ).toThrow(EnvValidationError);
    expect(
      loadApiEnv({
        ...baseSecrets,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://sosyospark.com',
        RESEND_API_KEY: 'test-resend-key',
        TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
      }).FINANCE_ENCRYPTION_KEY,
    ).toBe('test-finance-envelope-key-at-least-32-chars');
  });

  it('builds database and redis urls without logging secrets', () => {
    const dbUrl = buildDatabaseUrl({
      POSTGRES_HOST: '127.0.0.1',
      POSTGRES_PORT: 5432,
      POSTGRES_DB: 'sosyospark',
      POSTGRES_USER: 'sosyospark',
      POSTGRES_PASSWORD: 'secret-value',
    });
    const redisUrl = buildRedisUrl({
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: 6379,
      REDIS_PASSWORD: 'redis-secret',
    });
    expect(dbUrl).toContain('postgresql://');
    expect(redisUrl).toContain('redis://');
    expect(dbUrl.includes('secret-value')).toBe(true);
    expect(redisUrl.includes(encodeURIComponent('redis-secret'))).toBe(true);
  });
});
