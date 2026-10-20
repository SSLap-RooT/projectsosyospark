# Mesajlaşma dock'u — 2026-10-20

## Kapsam

- Masaüstünde sağ altta sohbet listesi, arama, okunmamış sayıları ve bağımsız sohbet panelleri.
- Geniş ekranda iki, dar masaüstünde bir görünür sohbet; diğer açık sohbetlere geçiş, küçültme ve taslakların korunması.
- Mobilde mevcut mesaj listesi ve ayrı tam ekran sohbet; bağımsız geçmiş kaydırma, safe-area ve visualViewport ile klavye alanına uyum.
- Mevcut authenticated SSE altyapısı kullanılır. Akış, menü, grup ve özel sohbetler sekme başına tek bağlantıyı paylaşır. Yeni servis/paket veya migration yoktur.
- Anlık mesaj ve okundu bilgisi; yazıyor, çevrimiçi veya son görülme özelliği eklenmedi.
- Bağlantı geri geldiğinde HTTP üzerinden sayfalı telafi; hata durumunda taslak kaybolmaz. Yeni mesajlar geçmiş okunurken kaydırmayı zorlamaz.
- Okuma işareti yalnız görünür, odaklı sekmede ve sohbetin altına ulaşılmışken gönderilir. Sunucu işareti belirtilen mesaja sınırlar ve geriye ilerletmez.
- Arkadaşlık/engelleme/moderasyon kuralları ve hesap genelindeki mevcut 5 saniye gönderim sınırı korunur.

## Doğrulama

API entegrasyonları yalnız bu görev için oluşturulan PostgreSQL/Redis üzerinde çalıştırıldı; canlı veri kullanılmadı.

- Mesajlaşma entegrasyonu: iki kullanıcıya doğru SSE kapsamı, üçüncü kullanıcıya erişim reddi, okuma yarışı/monotonik işaret, mikrosaniye hassasiyetinde geçmiş ve sohbet sayfalaması, hatalı cursor.
- Web regresyonları: liste arama/sayfalama/yenileme, panel kapasitesi, taslaklar, görünmeyen sohbetin okunmaması, SSE tekrarları, bağlantı telafisi, gönderim hatası.
- Okundu yarışı için ayrı regresyon: geç tamamlanan eski HTTP yanıtı, daha önce SSE ile gelen okundu bilgisini geri alamaz. Test önce hatayı üretti, ardından düzeltmeyle geçti.
- Gerçek Chromium: iki ayrı oturum arasında yenilemesiz mesaj ve okundu bilgisi; çoklu panelde tek SSE; 390×844, 360×740 ve kısaltılmış 390×480 görünümde yazma alanı; üst/alt menülerin sohbeti örtmemesi; açık/koyu tema ekran görüntüleri.
- Mevcut sohbet güvenliği entegrasyonları ve realtime birim testleri ayrıca çalıştırıldı.

Yeniden çalıştırma (servisli testlerde canlı olmayan test ortamı şarttır):

```bash
pnpm --filter @sosyospark/web exec vitest run src/features/messages src/features/shell src/features/groups/group-chat-room.test.tsx src/features/feed --maxWorkers=1
pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/messaging/phase-d.integration.test.ts src/chat-safety/chat-safety.integration.test.ts --maxWorkers=1
pnpm --filter @sosyospark/api exec vitest run src/realtime/realtime.service.test.ts src/chat-safety/chat-safety.policy.test.ts --maxWorkers=1
pnpm --filter @sosyospark/web typecheck
pnpm --filter @sosyospark/api typecheck
pnpm --filter @sosyospark/web build
pnpm --filter @sosyospark/api build
git diff --check
```

## Yayın sınırı

Canlı deploy yapılmadı. Kullanıcı gerçek masaüstü/mobil ekranları görsel olarak kabul etti; commit/PR/CI ve başarılı PR CI sonrasında main birleştirmesi ile main CI doğrulamasını açıkça onayladı. Yerel testlerin veya yalnız PR CI sonucunun geçmesi tek başına `deploy=ready` anlamına gelmez: manuel yayın için canonical exact-main push CI sonucu da doğrulanmalıdır. Canlı deploy kullanıcıya bırakılır.

Realtime teslim mevcut tek API sürecinin mimarisini kullanır. Birden çok API replica'ya geçilirse süreçler arası fan-out ayrıca ele alınmalıdır; bu görev replica/topoloji değişikliği yapmaz. Yük testi yapılmadığından eşzamanlı kullanıcı kapasitesi garantisi verilmez.
