import type { Request } from 'express';

/**
 * İstemci IP'sini yalnızca nginx'in **ezerek yazdığı** başlıktan çözer.
 *
 * ## Tehdit modeli
 *
 * `X-Forwarded-For` başlığının ilk değeri istemci tarafından serbestçe
 * yazılabilir. nginx bu başlığı `$proxy_add_x_forwarded_for` ile kurduğunda
 * istemcinin gönderdiği zinciri korur ve yalnızca sonuna gerçek adresi ekler;
 * dolayısıyla ilk öğe saldırgan kontrolündedir. Bu değeri hız sınırı anahtarı
 * olarak kullanmak, her isteğe yeni bir kova açılmasına ve limitin tamamen
 * atlatılmasına yol açar (denetim BULGU-01).
 *
 * `CF-Connecting-IP` de aynı nedenle güvenilmez. Cloudflare edge bu başlığı
 * istemciden gelen değerin üzerine yazar; ancak bu yalnızca trafik gerçekten
 * Cloudflare üzerinden akarken geçerlidir. Sunucunun 443 portu genel ağa
 * açıktır (ufw: `443/tcp ALLOW IN Anywhere`) ve nginx yapılandırması bu
 * başlığı **ezmez**. IP'si bilinen bir saldırgan `https://188.132.198.109/`
 * adresine doğrudan bağlanıp `CF-Connecting-IP: 203.0.113.77` gönderebilir;
 * her istekte farklı bir değer yazarak kayıt, giriş ve parola sıfırlama
 * sınırlarını tamamen atlatır (denetim BULGU-R2-01).
 *
 * Ayrıca nginx aynı makinede çalıştığı için `req.socket.remoteAddress`
 * **her zaman** `127.0.0.1`'dir; "eş adresi Cloudflare aralığında mı" gibi bir
 * kontrol ön koşulu ayırt etmez. Bu yüzden güven kararı yalnızca nginx'in
 * yapılandırma düzeyinde ezdiği başlığa dayanmalıdır.
 *
 * ## Çözüm
 *
 * `resolver` yalnızca şu sırayı kullanır:
 *
 * 1. `X-Real-IP` — nginx `proxy_set_header X-Real-IP $remote_addr;` ile
 *    **her istekte** kurar. `$remote_addr` TCP bağlantısının kaynak adresidir;
 *    istemci bu değeri başlık yazarak değiştiremez, çünkü nginx istemcinin
 *    gönderdiği değerin üzerine yazar.
 * 2. `req.ip` — Express `trust proxy` çözümlemesi. `trust proxy` yalnızca
 *    `loopback` için açıktır ve nginx `X-Forwarded-For`'u `$remote_addr` ile
 *    kurduğu için bu değer de istemci kontrolünde değildir.
 *
 * `X-Forwarded-For` ve `CF-Connecting-IP` **hiçbir aşamada** doğrudan okunmaz.
 *
 * ## Not: Cloudflare arkasındaki gerçek istemci IP'si
 *
 * nginx'e `set_real_ip_from` / `real_ip_header CF-Connecting-IP` /
 * `real_ip_recursive on` direktifleri eklendiğinde `$remote_addr` gerçek
 * istemci IP'sine dönüşür ve bu fonksiyon Cloudflare arkasında da doğru
 * sonucu verir. Bu direktifler eklenmediği sürece `X-Real-IP` Cloudflare
 * edge IP'sini döndürür: bu bir güvenlik açığı değildir, yalnızca IP başına
 * kota birden fazla kullanıcıyı paylaştırır (daha katı davranır).
 */
export function resolveClientIp(req: Request): string | undefined {
  const realIp = normalizeIp(req.header('x-real-ip'));
  if (realIp) return realIp;

  return normalizeIp(req.ip);
}

/**
 * Boşlukları kırpar, çoklu değer zincirinin yalnızca ilk öğesini alır ve
 * biçimsel olarak makul olmayan değerleri reddeder.
 */
function normalizeIp(value: string | undefined): string | undefined {
  if (!value) return undefined;
  let first = value.split(',')[0]?.trim();
  if (!first || first.length === 0 || first.length > 64) return undefined;
  // IPv4-mapped IPv6 (`::ffff:1.2.3.4`) biçimini sadeleştir; aksi hâlde aynı
  // istemci iki farklı hız sınırı anahtarı üretir.
  if (first.toLowerCase().startsWith('::ffff:')) {
    const mapped = first.slice('::ffff:'.length);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(mapped)) first = mapped;
  }
  // Yalnızca IP karakterlerine izin ver: rakam, harf, nokta, iki nokta, yüzde
  // (IPv6 zone) ve köşeli parantez. Bu, anahtar uzayına gömülü CR/LF veya
  // beklenmedik karakterleri dışarıda tutar.
  if (!/^[0-9a-fA-F:.%[\]_-]+$/.test(first)) return undefined;
  return first;
}

/** Test edilebilirlik için dışa aktarılır. */
export const __testing = { normalizeIp };
