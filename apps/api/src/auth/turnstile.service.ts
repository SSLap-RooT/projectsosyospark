import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { API_ENV } from '../tokens.js';
import { AuthHttpException } from './auth.errors.js';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 5_000;

/** Cloudflare siteverify yanıtı (kullandığımız alanlar). */
interface SiteVerifyOutcome {
  success?: boolean;
  hostname?: string;
  action?: string;
  cdata?: string;
  challenge_ts?: string;
  'error-codes'?: string[];
}

/**
 * Cloudflare Turnstile doğrulaması.
 *
 * Anahtar tanımlı değilse (yerel geliştirme, test) doğrulama atlanır ve
 * `configured` false döner; böylece akış testlerde ağ çağrısı yapmaz.
 * Üretimde anahtar zorunludur; `TURNSTILE_SECRET_KEY` ve
 * `TURNSTILE_EXPECTED_HOSTNAME` yoksa config şeması başlangıçta hata verir.
 *
 * Doğrulama başarısızsa ya da Cloudflare'e ulaşılamazsa istek reddedilir
 * (fail-closed): captcha servisi çöktüğünde kapı açık kalmamalıdır.
 *
 * Denetim BULGU-03: yanıt yalnızca `success` için değil, `hostname` ve
 * `action` için de kontrol edilir. Aksi hâlde başka bir alan adında üretilmiş
 * geçerli bir token bu uygulamada kabul edilir (cross-site token reuse) ve
 * token'ın hangi eylem için üretildiği doğrulanmamış olur.
 */
@Injectable()
export class TurnstileService {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  get configured(): boolean {
    return Boolean(this.env.TURNSTILE_SECRET_KEY);
  }

  async assertToken(
    token: string | undefined,
    remoteIp: string | undefined,
    expectedAction?: string,
  ): Promise<void> {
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

    let outcome: SiteVerifyOutcome;
    try {
      const response = await fetch(VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
      outcome = (await response.json()) as SiteVerifyOutcome;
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

    // Token'ın bu alan adı için üretildiğini doğrula. Beklenen alan adı ayrı
    // bir ortam değişkeni gerektirmez: uygulamanın kendi origin'inden türetilir
    // (`APP_ORIGIN` üretimde her koşulda tanımlıdır ve genel HTTPS origin
    // olmak zorundadır). Cloudflare hostname döndürmediyse bağlama kurulamaz;
    // güvenli tarafta kalıp reddediyoruz.
    const expectedHostnames = expectedOriginHostnames(this.env.APP_ORIGIN);
    if (expectedHostnames.length > 0) {
      const hostname = typeof outcome.hostname === 'string' ? outcome.hostname.trim() : '';
      const normalized = hostname.toLowerCase();
      const matches = expectedHostnames.some((candidate) =>
        constantTimeEqual(normalized, candidate),
      );
      if (!matches) {
        throw new AuthHttpException('CAPTCHA_FAILED', HttpStatus.BAD_REQUEST, 'Captcha failed');
      }
    }

    // Token'ın beklenen eylem için üretildiğini doğrula. Widget action
    // göndermiyorsa yanıt action alanını boş bırakır; çağıran bir eylem
    // belirttiyse eşleşme zorunludur.
    if (expectedAction) {
      const action = typeof outcome.action === 'string' ? outcome.action.trim() : '';
      if (!constantTimeEqual(action, expectedAction)) {
        throw new AuthHttpException('CAPTCHA_FAILED', HttpStatus.BAD_REQUEST, 'Captcha failed');
      }
    }
  }
}

/**
 * `APP_ORIGIN` değerinden beklenen Turnstile alan adlarını türetir.
 *
 * Ayrı bir ortam değişkeni eklemek yerine origin'den türetilir. Ancak origin
 * tek başına yeterli değildir: nginx `sosyospark.com` ve `www.sosyospark.com`
 * için aynı sunucu bloğunu kullanır ve sertifika ikisini de kapsar; apex'ten
 * gelen bir ziyaretçi `www`'a yönlenmez. Yalnızca apex kontrol edilseydi
 * `www.sosyospark.com` üzerinden yapılan her kayıt reddedilirdi. Bu yüzden
 * apex için `www` varyantı da kabul edilir.
 *
 * Alt alan adı yönü bilinçli olarak eklenmez: `www` dışında bir yönlendirme
 * yoktur, dolayısıyla başka bir ana makine adı beklenmemelidir.
 *
 * Ayrıştırılamayan bir origin için boş dizi döner; bu durumda hostname
 * bağlaması kurulmaz (geliştirme dışında gerçekleşmez, çünkü şema
 * `APP_ORIGIN`'i zaten doğrular).
 */
function expectedOriginHostnames(appOrigin: string | undefined): string[] {
  if (!appOrigin) return [];
  try {
    const hostname = new URL(appOrigin).hostname.trim().toLowerCase();
    if (hostname.length === 0) return [];
    if (hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
      return [hostname];
    }
    return hostname.startsWith('www.')
      ? [hostname, hostname.slice(4)]
      : [hostname, `www.${hostname}`];
  } catch {
    return [];
  }
}

/** Test edilebilirlik için dışa aktarılır. */
export const __testing = { expectedOriginHostnames };

/**
 * Karşılaştırma süresini girdiye bağlı tutmamak için sabit zamanlı eşitlik.
 * Değerler gizli değil; ancak tutarlı davranış hata ayıklamayı da kolaylaştırır.
 */
function constantTimeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let index = 0; index < length; index += 1) {
    diff |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }
  return diff === 0;
}
