import { HttpStatus } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from '@sosyospark/config';
import { TurnstileService, __testing } from './turnstile.service.js';
import { AuthHttpException } from './auth.errors.js';

const ORIGIN = 'https://sosyospark.com';

function serviceWith(appOrigin = ORIGIN): TurnstileService {
  return new TurnstileService({ APP_ORIGIN: appOrigin, TURNSTILE_SECRET_KEY: 'secret' } as ApiEnv);
}

function stubSiteVerify(outcome: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(outcome), { status: 200 })),
  );
}

function rejection(promise: Promise<void>): Promise<AuthHttpException> {
  return promise.then(
    () => {
      throw new Error('expected the call to reject');
    },
    (error: unknown) => {
      if (!(error instanceof AuthHttpException)) throw error;
      return error;
    },
  );
}

describe('TurnstileService', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is a no-op when no secret is configured', async () => {
    const service = new TurnstileService({ APP_ORIGIN: ORIGIN } as ApiEnv);
    await expect(service.assertToken(undefined, undefined, 'register')).resolves.toBeUndefined();
  });

  it('accepts a token bound to the expected hostname and action', async () => {
    stubSiteVerify({ success: true, hostname: 'sosyospark.com', action: 'register' });
    await expect(serviceWith().assertToken('tok', '1.2.3.4', 'register')).resolves.toBeUndefined();
  });

  it('accepts a token issued on the www variant of the apex host', async () => {
    // nginx hem apex hem www için aynı sunucu bloğunu kullanır ve apex'i www'a
    // yönlendirmez; bu yüzden www üzerinden yapılan kayıt reddedilmemelidir.
    stubSiteVerify({ success: true, hostname: 'www.sosyospark.com', action: 'register' });
    await expect(serviceWith().assertToken('tok', undefined, 'register')).resolves.toBeUndefined();
  });

  it('rejects a token minted on a foreign hostname', async () => {
    stubSiteVerify({ success: true, hostname: 'evil.example', action: 'register' });
    const error = await rejection(serviceWith().assertToken('tok', undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  });

  it('rejects a token whose action does not match the expected action', async () => {
    stubSiteVerify({ success: true, hostname: 'sosyospark.com', action: 'login' });
    const error = await rejection(serviceWith().assertToken('tok', undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  });

  it('rejects a token that carries no action when one is expected', async () => {
    stubSiteVerify({ success: true, hostname: 'sosyospark.com' });
    const error = await rejection(serviceWith().assertToken('tok', undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  });

  it('rejects a token that carries no hostname', async () => {
    stubSiteVerify({ success: true, action: 'register' });
    const error = await rejection(serviceWith().assertToken('tok', undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  });

  it('rejects when siteverify reports failure', async () => {
    stubSiteVerify({ success: false });
    const error = await rejection(serviceWith().assertToken('tok', undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  });

  it('fails closed when the verification service is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    const error = await rejection(serviceWith().assertToken('tok', undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('requires a token when a secret is configured', async () => {
    const error = await rejection(serviceWith().assertToken(undefined, undefined, 'register'));
    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  });

  it('derives the expected host set from the configured origin', () => {
    expect(__testing.expectedOriginHostnames('https://sosyospark.com')).toEqual([
      'sosyospark.com',
      'www.sosyospark.com',
    ]);
    expect(__testing.expectedOriginHostnames('https://www.sosyospark.com')).toEqual([
      'www.sosyospark.com',
      'sosyospark.com',
    ]);
    // Alt alan adları için yalnızca kendisi; www türetmesi apex'e özgüdür.
    expect(__testing.expectedOriginHostnames('https://app.sosyospark.com')).toEqual([
      'app.sosyospark.com',
      'www.app.sosyospark.com',
    ]);
    expect(__testing.expectedOriginHostnames('http://127.0.0.1:3000')).toEqual(['127.0.0.1']);
    expect(__testing.expectedOriginHostnames(undefined)).toEqual([]);
    expect(__testing.expectedOriginHostnames('not a url')).toEqual([]);
  });
});
