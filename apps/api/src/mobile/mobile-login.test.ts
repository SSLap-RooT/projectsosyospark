import type { ExecutionContext } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type { DatabaseClient } from '@sosyospark/database';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/auth.service.js';
import { rateLimited, unauthorized } from '../auth/auth.errors.js';
import { OriginGuard } from '../auth/origin.guard.js';
import type { RateLimitService } from '../auth/rate-limit.service.js';
import { MobileController } from './mobile.controller.js';

const env = {
  SESSION_COOKIE_SECURE: true,
  APP_ORIGIN: 'https://sosyospark.com',
  CORS_ORIGIN: 'https://sosyospark.com',
} as ApiEnv;

function fixture() {
  const login = vi.fn();
  const sql = vi.fn();
  const controller = new MobileController(
    { login } as unknown as AuthService,
    env,
    { sql } as unknown as DatabaseClient,
    {} as RateLimitService,
  );
  const headers = {
    'x-real-ip': '203.0.113.9',
    'x-forwarded-for': '198.51.100.99',
    'user-agent': 'SosyoSpark Android',
    'x-request-id': 'native-login-test',
  };
  const req = {
    ip: '127.0.0.1',
    header: (name: string) => headers[name as keyof typeof headers],
  } as unknown as Request;
  const setHeader = vi.fn();
  const cookie = vi.fn();
  const res = { setHeader, cookie } as unknown as Response;
  return { controller, login, sql, req, res, setHeader, cookie };
}

describe('native login preserves the existing authentication boundary', () => {
  it('uses the shared login service and returns its session with the existing cookie name', async () => {
    const f = fixture();
    const user = { id: 'fixture-user' };
    f.login.mockResolvedValue({ token: 'test-session-only', user });
    const result = await f.controller.login(
      { email: '  member@example.com  ', password: 'fixture-password' },
      f.req,
      f.res,
    );
    expect(f.login).toHaveBeenCalledExactlyOnceWith(
      { email: 'member@example.com', password: 'fixture-password' },
      {
        ip: '203.0.113.9',
        userAgent: 'SosyoSpark Android',
        correlationId: 'native-login-test',
      },
    );
    expect(result).toEqual({
      ok: true,
      token: 'test-session-only',
      cookieName: '__Host-sosyospark_session',
      user,
    });
    expect(f.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(f.sql).not.toHaveBeenCalled();
    expect(f.cookie).not.toHaveBeenCalled();
  });

  it.each([unauthorized('INVALID_CREDENTIALS'), rateLimited()])(
    'preserves shared authentication rejection and emits no session response (%s)',
    async (failure) => {
      const f = fixture();
      f.login.mockRejectedValue(failure);
      await expect(
        f.controller.login(
          { email: 'member@example.com', password: 'fixture-password' },
          f.req,
          f.res,
        ),
      ).rejects.toBe(failure);
      expect(f.setHeader).not.toHaveBeenCalled();
      expect(f.sql).not.toHaveBeenCalled();
      expect(f.cookie).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['https://sosyospark.com', true],
    ['https://untrusted.example', false],
    [undefined, false],
  ])('keeps origin protection for native writes (%s)', (origin, allowed) => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'POST', headers: { origin } }),
      }),
    } as ExecutionContext;
    const guard = new OriginGuard(env);
    if (allowed) expect(guard.canActivate(context)).toBe(true);
    else expect(() => guard.canActivate(context)).toThrow();
  });
});
