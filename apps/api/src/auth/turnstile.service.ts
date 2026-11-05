import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { API_ENV } from '../tokens.js';
import { AuthHttpException } from './auth.errors.js';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 5_000;

/**
 * Cloudflare Turnstile doğrulaması.
 *
 * Anahtar tanımlı değilse (yerel geliştirme, test) doğrulama atlanır ve
 * `configured` false döner; böylece akış testlerde ağ çağrısı yapmaz.
 * Üretimde anahtar tanımlanmalıdır: `TURNSTILE_SECRET_KEY`.
 * Doğrulama başarısızsa ya da Cloudflare'e ulaşılamazsa istek reddedilir
 * (fail-closed): captcha servisi çöktüğünde kapı açık kalmamalıdır.
 */
@Injectable()
export class TurnstileService {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  get configured(): boolean {
    return Boolean(this.env.TURNSTILE_SECRET_KEY);
  }

  async assertToken(token: string | undefined, remoteIp: string | undefined): Promise<void> {
    if (!this.configured) {
      return;
    }
    if (!token) {
      throw new AuthHttpException('CAPTCHA_REQUIRED', HttpStatus.BAD_REQUEST, 'Captcha required');
    }

    const body = new URLSearchParams({
      secret: this.env.TURNSTILE_SECRET_KEY as string,
      response: token,
    });
    if (remoteIp) {
      body.set('remoteip', remoteIp);
    }

    let outcome: { success?: boolean; 'error-codes'?: string[] };
    try {
      const response = await fetch(VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
      outcome = (await response.json()) as typeof outcome;
    } catch {
      throw new AuthHttpException(
        'CAPTCHA_UNAVAILABLE',
        HttpStatus.SERVICE_UNAVAILABLE,
        'Captcha unavailable',
      );
    }

    if (outcome.success !== true) {
      throw new AuthHttpException('CAPTCHA_FAILED', HttpStatus.BAD_REQUEST, 'Captcha failed');
    }
  }
}
