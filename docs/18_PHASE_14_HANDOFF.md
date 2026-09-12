# SosyoSpark — Phase 14 Handoff

**Aşama:** 14 — Premium üyelik ve işletme reklam sistemi  
**Durum:** FINAL_REVIEW

## Kapsam

- Premium plan, entitlement setting, subscription ve subscription history modeli tamamlandı.
- Premium satın alma user wallet bakiyesiyle immutable ledger üzerinden atomik ve idempotent çalışıyor.
- Premium entitlement backend tarafından hesaplanıyor; session response, premium status ve limit özeti client claim'e dayanmaz.
- Grup oluşturma ve post medya limitleri backend entitlement policy üzerinden uygulanıyor.
- Business reklam pricing rule, campaign ve status history modeli tamamlandı.
- Reklam oluşturma yalnız active business profile owner/admin için açık; staff ve business dışı aktörler reddediliyor.
- Reklam admin approval, business wallet activation payment, cancel/refund ve ViewerScope hedeflemeli sponsored feed entegrasyonu tamamlandı.
- Reklam görsel upload/remove akışı mevcut post medya güvenlik hattını reuse ederek tamamlandı.
- TR/EN/DE premium ve reklam route iskeletleri mevcut kapsamda build'e dahil edildi.

## Migration

- **Ad:** `0010_phase_14_premium_ads`
- **Dosya:** `packages/database/drizzle/0010_phase_14_premium_ads.sql`
- Yeni migration oluşturulmadı.
- `pnpm db:status` sonucunda migration `10` applied göründü.

## Premium

- İlk planlar seed edilir: `monthly` 30 gün, `yearly` 365 gün.
- Fiyatlar `price_kurus` bigint olarak tutulur; binary float kullanılmaz.
- Entitlement ayarları singleton `premium_entitlement_settings` satırından okunur.
- Aktif subscription yalnız `status='active'` ve `expires_at > now()` ise entitlement sağlar.
- Süresi dolan subscription, entitlement okuma sırasında `expired` yapılır.
- Satın alma aynı idempotency key ile tek ledger transaction üretir.
- Gerçek paralel satın alma aynı idempotency key ile tek charge üretir.
- Aktif subscription extension mevcut bitiş tarihinden devam eder.

## Reklam

- `ad_pricing_rules` server-side fiyat ve süre kaynağıdır.
- `ad_campaigns.price_kurus`, kampanya oluşturma anında pricing rule üzerinden snapshot alınır.
- Client `priceKurus`, approval status veya ledger transaction id gönderemez.
- Reklam oluşturma yalnız organization profile owner/admin için çalışır.
- Organization ve profile active, type business olmalıdır.
- Province reklam işletmenin ilinde, district reklam işletmenin ilçesinde oluşturulabilir.
- Admin approval:
  - `super_admin`: tüm kampanyalar
  - `province_admin`: kendi ili
  - `district_admin`: kendi ilçesi
- Sponsored feed item normal post tablosuna yazılmaz; feed response `items` içinde `type='sponsored'` ayrı item olarak dönebilir.
- Feed pagination `posts` cursor akışını bozmadan sponsored item enjekte eder.

## Cancel / Refund

- Başlamamış ve ödeme alınmış kampanya cancel edilince orijinal reklam payment transaction'ı değiştirilmez.
- Business wallet refund, `ads.cancel_refund` ledger compensating transaction ile yapılır.
- Refund idempotency key campaign public id'dir; aynı campaign için yalnız bir refund oluşur.
- Paralel/tekrar cancel çift refund üretmez.
- Başlamış kampanya cancel edilir; otomatik refund üretilmez.
- Rejected ve charge edilmemiş kampanya için refund oluşmaz.

## Ad Image Upload

- `POST /api/v1/ads/:publicId/image` ve `DELETE /api/v1/ads/:publicId/image` tamamlandı.
- JPEG, PNG ve WebP desteklenir.
- Magic/signature validation ve declared MIME eşleşmesi zorunludur.
- Boyut limiti mevcut `POST_MEDIA_MAX_BYTES` env ayarını reuse eder.
- Metadata/EXIF temizliği mevcut posts image safety hattından geçer.
- Object storage key `ads/{campaignPublicId}/...` altında private tutulur.
- Internal storage key public API response içinde görünmez; yalnız route bazlı `imageUrl` döner.
- Update/remove sonrası eski object best-effort cleanup ile silinir.
- Yetkisiz business/staff başka campaign görselini değiştiremez.

## Doğrulama

Phase 14 final suite, gerçek PostgreSQL ile son kod üzerinde iki kez geçti:

- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/phase14.integration.test.ts` — passed, 2 tests, 1st final run.
- Aynı komut — passed, 2 tests, 2nd final run.

Regression:

- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/finance/finance.integration.test.ts src/organizations/organizations.integration.test.ts src/posts/posts.integration.test.ts src/groups/groups.integration.test.ts` — passed, 4 files, 55 tests.

Son kalite:

- `pnpm format:check` — passed.
- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `pnpm build` — passed.
- `pnpm db:status` — passed; Phase 14 tabloları listelendi ve migration 10 applied göründü.
- `git diff --check` — passed.

## Bulunan Production Hataları

- Premium paralel purchase için aynı idempotency key ile gerçek eşzamanlı isteklerde race riski vardı; purchase transaction başında user row lock ile serialize edildi.
- Ads owner/admin membership join'i `organization_memberships.profile_id = organization_profiles.id` varsayımı yapıyordu; owner membership `profile_id = null` olabildiği için business owner reklam yönetim akışları kırılıyordu. Join'ler organization id + nullable profile kuralına göre düzeltildi.
- Ad cancel-before-start refund orijinal ledger transaction reversal semantiğine yaslanıyordu; istenen davranış için orijinali değiştirmeyen compensating `ads.cancel_refund` transaction eklendi.
- Posts ve ads aynı `ObjectStorageService` token'ını ayrı provider olarak kurunca posts storage fault/cleanup davranışı farklı instance'a düşebiliyordu; ortak `StorageModule` ile tek instance'a indirildi.

## Çalıştırılmayanlar

- Browser/screenshot QA çalıştırılmadı.
- Full `pnpm check` çalıştırılmadı.
- Auth suite'teki bilinen 429/401 drift bu görevde kovalanmadı.

## Git

Commit veya push yapılmadı.
