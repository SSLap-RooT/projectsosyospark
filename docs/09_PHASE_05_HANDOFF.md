# SosyoSpark — Aşama 05 Handoff

**Aşama:** 05 — Konum sistemi ve ViewerScope  
**Durum:** REVIEW_REQUIRED

## 1. Migration

- **Ad:** `0001_natural_mathemanic`
- **Dosya:** `packages/database/drizzle/0001_natural_mathemanic.sql`
- **Strateji:** Forward-only; eski migration dosyaları değiştirilmedi.
- **Uygulama:** `pnpm db:migrate`

## 2. Tablolar

| Tablo                   | Amaç                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| `provinces`             | Türkiye il master data; `code`, Türkçe `name`, URL güvenli `slug`             |
| `districts`             | İlçe master data; `province_id` FK, `code`, Türkçe `name`, URL güvenli `slug` |
| `user_locations`        | Kullanıcının aktif/pasif konum kayıtları                                      |
| `user_location_history` | Append-only konum değişiklik geçmişi                                          |

Önemli index/constraint:

- `provinces_code_uidx`, `provinces_slug_uidx`
- `districts_code_uidx`, `districts_province_slug_uidx`
- Slug CHECK: `^[a-z0-9]+(-[a-z0-9]+)*$`
- `user_locations_one_active_uidx`: kullanıcı başına tek aktif konum (`is_active = true`)
- History kayıtları silinmez; değişimler yeni satır olarak eklenir.

## 3. Seed

- **Komut:** `pnpm db:seed:locations`
- **Kod:** `packages/database/src/location-seed.ts`, `packages/database/src/seed-locations.ts`
- **Sürüm:** `turkiyeapi-v1-2025-2026-05-21`
- **Kaynak:** `https://api.turkiyeapi.dev/v1/provinces`
- **Kaynak meta:** TurkiyeAPI v2 meta/dokümantasyonunda 2025 veri seti, son güncelleme 2026-05-21, 81 il ve 973 ilçe belirtiliyor.
- **Güncelleme yöntemi:** Kaynaktan JSON alınır, `slugifyLocationName` ile deterministik slug üretilir, seed dosyası sürümlenir. Seed `code` üzerinden upsert eder; tekrar çalıştırma duplicate üretmez.
- Türkçe il/ilçe adları korunur; sluglar merkezi `packages/database/src/slug.ts` ile üretilir.

## 4. 30 Gün Kuralı

- İlk konum seçimi `POST /api/v1/profile/location` ile serbesttir.
- Sonraki değişiklik `PATCH /api/v1/profile/location` ile yapılır.
- Backend transaction içinde aktif konumu okur, il/ilçe ilişkisini doğrular, `changed_at + 30 gün` hesabını uygular.
- Süre dolmadan değişiklik `LOCATION_CHANGE_WAIT_REQUIRED` ve `details.remainingWaitSeconds`, `details.nextLocationChangeAt`, `details.waitDays` alanlarıyla reddedilir.
- Değişim başarılıysa eski aktif kayıt pasife çekilir, yeni aktif kayıt oluşturulur ve history satırı eklenir.

## 5. ViewerScope

Merkezi model:

- `userId`
- `provinceId`, `districtId`
- `provinceSlug`, `districtSlug`
- `locationChangedAt`, `nextLocationChangeAt`
- `platformRole`
- `adminProvinceId`, `adminDistrictId`

Kod:

- `apps/api/src/locations/viewer-scope.ts`
- `apps/api/src/locations/location-policy.service.ts`
- `apps/api/src/locations/locations.repository.ts`
- `apps/api/src/locations/locations.service.ts`

Kurallar:

- Normal kullanıcı başka il verisini göremez.
- İl kapsamlı içerik aynı ilin tüm ilçelerine görünür.
- İlçe kapsamlı içerik yalnız aynı ilçeye görünür.
- Controller geo SQL yazmaz; `ViewerScope` ve policy/repository katmanı kullanılır.

## 6. RLS Kararı

- **ADR:** `ADR-024 — PostgreSQL RLS ve ViewerScope`
- **Karar:** Aşama 05’te PostgreSQL RLS etkinleştirilmedi.
- **Gerekçe:** Uygulama bağlantı rolü, migration rolü ve background job rol ayrımı netleşmeden RLS tek sınır yapılmayacak. PostgreSQL RLS default-deny ve policy gücü sunsa da owner/superuser bypass, `BYPASSRLS`, FK/unique bypass davranışları nedeniyle bu fazda merkezi `ViewerScope` zorunlu güvenlik sınırı seçildi.
- RLS ileride defense-in-depth olarak yeniden değerlendirilecek; ViewerScope zorunlu kalacak.

## 7. API Endpointleri

| Method | Path                                                | Not                             |
| ------ | --------------------------------------------------- | ------------------------------- |
| GET    | `/api/v1/locations/provinces`                       | İl listesi                      |
| GET    | `/api/v1/locations/provinces/:provinceId/districts` | İle bağlı ilçeler               |
| GET    | `/api/v1/profile/location`                          | Oturumlu kullanıcının konumu    |
| POST   | `/api/v1/profile/location`                          | İlk konum seçimi                |
| PATCH  | `/api/v1/profile/location`                          | 30 gün kuralıyla konum değişimi |

Tüm location/profile location cevapları `Cache-Control: no-store` döndürür. Başka kullanıcı adına konum değiştirme endpoint/payload yüzeyi yoktur; userId session’dan alınır.

Sözleşmeler:

- `packages/contracts/src/locations.ts`
- Session cevabında `hasLocation` gerçek aktif konumdan hesaplanır; `user.location` nullable olarak döner.

## 8. Web Route’ları

Onboarding:

- `/onboarding/konum`
- `/en/onboarding/location`
- `/de/onboarding/standort`

Başarılı seçim sonrası:

- TR: `/{provinceSlug}/{districtSlug}`
- EN: `/en/{provinceSlug}/{districtSlug}`
- DE: `/de/{provinceSlug}/{districtSlug}`

Konum ayarları:

- `/ayarlar/konum`
- `/en/settings/location`
- `/de/einstellungen/standort`

## 9. Test Sonuçları

Geçen hedefli kontroller:

- `pnpm --filter @sosyospark/contracts typecheck`
- `pnpm --filter @sosyospark/database typecheck`
- `pnpm --filter @sosyospark/api typecheck`
- `pnpm --filter @sosyospark/web typecheck`
- `pnpm --filter @sosyospark/database test:unit` — 2 test
- `pnpm --filter @sosyospark/api test:unit` — 17 test
- `pnpm --filter @sosyospark/web test:unit` — 26 test
- `pnpm --filter @sosyospark/contracts test:unit` — 7 test
- `pnpm test:integration --filter=@sosyospark/api` — 21 test
- `pnpm db:migrate` — migration uygulandı
- `pnpm db:seed:locations` — iki kez çalıştı, her seferinde 81 il / 973 ilçe

Kapsanan Phase 05 test başlıkları:

- seed idempotency
- geçerli il/ilçe ilişkisi
- yanlış ile bağlı ilçe reddi
- ilk konum seçimi
- ikinci aktif konum oluşmaması
- 30 gün dolmadan değişiklik reddi
- 30 gün sonunda değişiklik
- location history kaydı
- gerçek `hasLocation`
- ViewerScope üretimi/policy
- aynı il farklı ilçe kapsamı
- başka il verisinin reddi
- TR/EN/DE route helperları
- onboarding submit akışı

## 10. Bilinen Sınırlamalar

- RLS etkin değil; ADR-024 gereği sonraki geo tablolar çoğalınca defense-in-depth olarak yeniden değerlendirilecek.
- Admin/province/district admin scope alanları modelde genişletilebilir olarak var; admin bypass ve audit akışı henüz uygulanmadı.
- Feed/gönderi tabloları Aşama 06 kapsamı olduğu için ViewerScope şu an policy test fixture’larıyla doğrulanıyor.
- Türkiye verisi seed komutu ile yüklenir; migration dosyasına büyük seed SQL gömülmedi.

## 11. Sonraki Aşama

Aşama 06: temel ana akış ve gönderiler; metin gönderi, visibility + geo scope, kronolojik feed ve ViewerScope repository enforcement.
