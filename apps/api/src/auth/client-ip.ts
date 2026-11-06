import type { Request } from 'express';

/**
 * İstemci IP'sini yalnızca güvenilir edge başlıklarından çözer.
 *
 * Neden: `X-Forwarded-For` başlığının ilk değeri istemci tarafından serbestçe
 * yazılabilir. nginx bu başlığı `$proxy_add_x_forwarded_for` ile kurduğunda
 * istemcinin gönderdiği zinciri korur ve yalnızca sonuna gerçek adresi ekler;
 * dolayısıyla ilk öğe saldırgan kontrolündedir. Bu değeri hız sınırı anahtarı
 * olarak kullanmak, her isteğe yeni bir kova açılmasına ve limitin tamamen
 * atlatılmasına yol açar (denetim BULGU-01).
 *
 * Çözüm sırası:
 * 1. `CF-Connecting-IP` — Cloudflare edge bu başlığı istemciden gelen değerin
 *    üzerine yazar; sahtelenemez.
 * 2. `X-Real-IP` — nginx `$remote_addr` ile kurar (edge'den gelen gerçek adres).
 * 3. `req.ip` — Express `trust proxy` çözümlemesi (yalnızca loopback proxy'ye
 *    güvenildiği için son çare).
 *
 * `X-Forwarded-For` hiçbir aşamada doğrudan okunmaz.
 */
export function resolveClientIp(req: Request): string | undefined {
  const candidates = [req.header('cf-connecting-ip'), req.header('x-real-ip')];

  for (const candidate of candidates) {
    const normalized = normalizeIp(candidate);
    if (normalized) return normalized;
  }

  return normalizeIp(req.ip);
}

/**
 * Boşlukları kırpar, çoklu değer zincirinin yalnızca ilk öğesini alır ve
 * biçimsel olarak makul olmayan değerleri reddeder.
 */
function normalizeIp(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const first = value.split(',')[0]?.trim();
  if (!first || first.length === 0 || first.length > 64) return undefined;
  // Yalnızca IP karakterlerine izin ver: rakam, harf, nokta, iki nokta, yüzde
  // (IPv6 zone) ve köşeli parantez. Bu, anahtar uzayına gömülü CR/LF veya
  // beklenmedik karakterleri dışarıda tutar.
  if (!/^[0-9a-fA-F:.%[\]_-]+$/.test(first)) return undefined;
  return first;
}

/** Test edilebilirlik için dışa aktarılır. */
export const __testing = { normalizeIp };
