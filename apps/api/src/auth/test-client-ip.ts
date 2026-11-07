/**
 * Entegrasyon testleri için çakışmayan istemci IP'si üretir.
 *
 * ## Neden gerekli
 *
 * Kayıt ucu IP başına hız sınırı uygular ve sayaç Redis'te
 * `rl:register:ip:<sha256(ip)>` anahtarında tutulur. Testler `X-Forwarded-For`
 * ile IP'yi serbestçe seçebildiği için, iki test dosyası **aynı** IP'yi
 * ürettiğinde sayaç ortak olur: bir dosyanın kayıtları diğerinin kotasını
 * tüketir. Redis entegrasyon paketinde dosyalar arasında temizlenmediği için
 * (`fileParallelism: false` olsa bile dosyalar aynı Redis'i paylaşır) bu,
 * sıraya ve rastgele tohuma bağlı, tekrar üretilemeyen 429'lara yol açar.
 *
 * Somut gerileme: `auth.integration.test.ts` ve `posts.integration.test.ts`
 * ikisi de `203.0.<rastgele 1-100>.<sayaç>` üretiyordu. İki dosya da
 * `AUTH_RATE_LIMIT_REGISTER_IP_MAX` değerini yükseğe çekmediğinden, toplam
 * kayıt sayısı `203.0.x.y` kovasında limiti aşabiliyor ve "21-22. rate limits"
 * testi beklenen 201 yerine 429 alıyordu.
 *
 * ## Çözüm
 *
 * Her test dosyası `createTestIpAllocator` çağırırken kendine ait bir blok
 * seçer; sayaç dosya içinde artar. Böylece iki dosyanın ürettiği kümeler
 * ayrık kalır. Açık IP vermeyen `registerMember` çağrıları için de paylaşılan
 * bir varsayılan üretici vardır (`nextDefaultTestIp`), böylece tek bir sabit
 * IP'yi tüm paket boyunca paylaşan gizli ortak kova kalmaz.
 *
 * Blok numarası aşağıdaki tabloda listelenir — yeni bir test dosyası eklerken
 * boş bir blok seçilmelidir.
 */

/**
 * Test dosyalarına ayrılmış bloklar. Kayıt ucu yalnızca IP dizesine göre kova
 * açtığı için blokların `203.0.113.0/24` (RFC 5737, dokümantasyon aralığı)
 * içinde kalması zorunlu değil; ancak canlı trafikle karışmaması için
 * yönlendirilemeyen bir aralık kullanılır.
 *
 * | Blok | Kullanım |
 * | ---- | -------- |
 * | 10   | auth/auth.integration.test.ts |
 * | 11   | auth/registration-protection.integration.test.ts |
 * | 12   | posts/posts.integration.test.ts |
 * | 13   | posts/event-posting.integration.test.ts |
 * | 14   | auth/auth.integration.test.ts, "24." testi |
 * | 15+  | `registerMember` varsayılanı (açık IP verilmeyen çağrılar) |
 *
 * Yeni bir test dosyası eklerken boş bir blok seçilmelidir. 14, `auth.integration.test.ts`
 * içindeki "24." testine ayrılmıştır; o test ana dosyanın bloğunu kirletmemelidir.
 */

/**
 * Blok içinde serbest dolaşan bir IP üreticisi döndürür. Sayaç dosya ömrü
 * boyunca artar; aynı süreç yeniden başlarsa sıfırdan başlar ve bu sorun
 * değildir, çünkü yalnızca aynı anda çalışan dosyalar çakışabilir.
 *
 * Tükenme durumunda **hata atılmaz**: test süitleri bu üreticiyi yüzlerce kez
 * çağırabilir ve 254 sınırında patlamak, hız sınırıyla hiç ilgisi olmayan
 * testleri düşürürdü. Bunun yerine 254'ten sonra ikinci oktet döner; kayıt
 * uçları yalnızca tek bir IP dizesine göre kova açtığı için komşu bloklarla
 * çakışma riski yoktur. Dosya başına 254'ün üzerine çıkılıyorsa sayaç zaten
 * yeterince dağınık demektir; ayrı blok ayırmanın bir faydası kalmaz.
 */
export function createTestIpAllocator(block: number): () => string {
  let counter = 0;
  return () => {
    counter += 1;
    // Son oktet 1-254 aralığında kalmalı; 0 ve 255 ağ/broadcast adresleridir.
    const offset = Math.floor((counter - 1) / 254);
    const octet = ((counter - 1) % 254) + 1;
    return `203.0.${block + offset}.${octet}`;
  };
}

/**
 * Açık IP vermeyen `registerMember` çağrıları için paylaşılan üretici.
 *
 * Blok 15'ten başlar ve tükenmez: 254'ü aşınca blok 16, 17 … olarak devam eder,
 * böylece paket boyunca tek bir sabit IP'nin yeniden ortak kovaya dönüşmesi
 * engellenir.
 */
const nextDefault = createTestIpAllocator(15);

/**
 * `registerMember` varsayılanı. Her çağrıda yeni bir IP döndürür; böylece
 * açık IP vermeyen testler de tek bir ortak kovayı paylaşmaz.
 */
export function nextDefaultTestIp(): string {
  return nextDefault();
}
