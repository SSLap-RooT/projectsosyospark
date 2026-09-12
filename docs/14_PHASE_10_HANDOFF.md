# SosyoSpark — Aşama 10 Handoff

**Aşama:** 10 — Etkinlikler, katılım, bekleme listesi ve QR bilet  
**Durum:** TECHNICAL_ACCEPTANCE_PASSED

## Kapsam

- Ücretsiz etkinlik kategorileri, etkinlikler, status history, katılımlar, biletler, check-in session ve check-in kayıtları eklendi.
- Aktif organizer türleri: `user`, `group`, `platform_admin`.
- Ücretli etkinlik, cüzdan, ödeme, işletme organizer ve demo etkinlik eklenmedi.

## Veri Modeli

Migration: `packages/database/drizzle/0006_phase_10_events.sql`

Yeni tablolar:

- `event_categories`
- `events`
- `event_status_history`
- `event_participations`
- `event_tickets`
- `event_check_in_sessions`
- `event_check_ins`

Önemli kurallar:

- `ends_at > starts_at`, `registration_deadline <= starts_at`, `capacity > 0`.
- `is_free = true` DB CHECK ile zorunlu.
- Kullanıcı başına etkinlikte tek aktif participation partial unique index ile korunur.
- Participation başına tek aktif ticket ve token hash unique tutulur.
- Aynı participation/ticket yalnız bir kez check-in edilebilir.
- Kategori seed’i idempotent `ON CONFLICT DO UPDATE` ile çalışır.

## Backend

Yeni modül: `apps/api/src/events`

- `EventPolicy` admin scope, organizer yetkisi, status transition ve join/check-in kurallarını merkezileştirir.
- ViewerScope event list/detail/participants/participation yüzeylerinde zorunlu uygulanır.
- Join ve check-in transaction içinde `for update` ile yarış güvenli tasarlandı.
- Confirmed iptalinde ilk waitlist kaydı FIFO sıralamayla promote edilir ve ticket oluşturulur.
- Ticket QR payload DB hash’ini içermez; server HMAC imzalı opaque payload döner, DB’de yalnız payload hash’i saklanır.
- Ticket/QR/admin/event authenticated cevapları `Cache-Control: no-store` döndürür; mutasyonlar `OriginGuard` kullanır.

## API Endpointleri

- `GET/POST /api/v1/events`
- `GET /api/v1/events/categories`
- `GET /api/v1/events/mine`
- `GET/PATCH /api/v1/events/:slug`
- `POST /api/v1/events/:slug/submit`
- `POST /api/v1/events/:slug/join`
- `GET /api/v1/events/:slug/participation`
- `GET /api/v1/events/:slug/participants`
- `GET /api/v1/events/:slug/participants/waitlist`
- `POST /api/v1/events/:slug/participants/:participationPublicId/cancel`
- `GET /api/v1/tickets`
- `GET /api/v1/tickets/:publicId`
- `GET /api/v1/tickets/:publicId/qr`
- `POST /api/v1/events/:slug/check-in-sessions`
- `POST /api/v1/events/:slug/check-in-sessions/:sessionPublicId/close`
- `POST /api/v1/events/:slug/check-in`
- `GET /api/v1/admin/events/pending`
- `POST /api/v1/admin/events/:publicId/approve|reject|request-changes|cancel|complete`

## Web

TR:

- `/etkinlikler`, `/etkinlikler/olustur`, `/etkinliklerim`
- `/etkinlikler/:slug`, `/etkinlikler/:slug/yonet`, `/etkinlikler/:slug/check-in`
- `/biletlerim`, `/biletler/:publicId`

EN:

- `/en/events`, `/en/events/create`, `/en/my-events`
- `/en/events/:slug`, `/en/events/:slug/manage`, `/en/events/:slug/check-in`
- `/en/tickets`, `/en/tickets/:publicId`

DE:

- `/de/veranstaltungen`, `/de/veranstaltungen/erstellen`, `/de/meine-veranstaltungen`
- `/de/veranstaltungen/:slug`, `/de/veranstaltungen/:slug/verwalten`, `/de/veranstaltungen/:slug/check-in`
- `/de/tickets`, `/de/tickets/:publicId`

## Doğrulama

- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/events/events.integration.test.ts` — ilk gerçek PostgreSQL koşusunda 4 hata yakaladı; bekleme listesi sıralaması, event cursor pagination ve private participant list davranışı düzeltildikten sonra geçti.
- Aynı event integration komutu ikinci kez tekrar çalıştırıldı — geçti, 1 dosya / 11 test.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/groups/groups.integration.test.ts` — geçti, 1 dosya / 7 test.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/posts/posts.integration.test.ts` — geçti, 1 dosya / 34 test.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/social/social.integration.test.ts` — ilk kabul koşusunda Redis rate-limit izolasyonu nedeniyle 429 aldı; test-env limiti genişletildikten sonra geçti, 1 dosya / 12 test.
- `pnpm --filter @sosyospark/contracts build` — geçti
- `pnpm --filter @sosyospark/contracts typecheck` — geçti
- `pnpm --filter @sosyospark/database typecheck` — geçti
- `pnpm --filter @sosyospark/api typecheck` — geçti
- `pnpm --filter @sosyospark/web typecheck` — geçti
- `pnpm format:check` — geçti
- `pnpm lint` — geçti
- `pnpm typecheck` — geçti
- `pnpm build` — geçti
- `pnpm --filter @sosyospark/contracts test:unit` — geçti, 3 dosya / 11 test
- `pnpm --filter @sosyospark/database test:unit` — geçti, 1 dosya / 2 test
- `pnpm --filter @sosyospark/api test:unit` — geçti, 5 dosya / 19 test
- `pnpm --filter @sosyospark/web test:unit` — geçti, 14 dosya / 30 test
- `pnpm db:status` — sandbox içinde tsx IPC `EPERM`, onaylı dış sandbox koşusunda 30 tablo ve 7 applied migration gördü
- `git diff --check` — geçti

## Teknik Kabulde Yapılan Düzeltmeler

- Event cursor pagination sadece `public_id` kıyasladığı için `starts_at/created_at/submitted_at/joined_at` eşitliklerinde tekrar veya atlama üretebiliyordu; sort key + `publicId` içeren cursor yapısına geçirildi.
- `publicParticipantList = false` olan etkinliklerde normal kullanıcılar boş liste ile 200 alabiliyordu; participant/waitlist listeleme manager/admin yetkisine kapatıldı.
- Paralel waitlist join sırasında pozisyonlar eşzamanlı count okuması yüzünden deterministik değildi; waitlist insert transaction içinde pozisyonlar yeniden sıralanacak şekilde düzeltildi.
- Sosyal integration suite kabul koşusunda önceki suite'lerle aynı Redis IP rate-limit anahtarını paylaştığı için izole olmayan 429 üretebiliyordu; test-env limiti diğer uzun integration suite'leriyle uyumlu hale getirildi.

## Çalıştırılmayan Kapsam

- `pnpm check` bu teknik kabul talimatı gereği çalıştırılmadı.
- Browser smoke, screenshot ve görsel QA bu teknik kabul talimatı gereği çalıştırılmadı.
- QR görsel bitmap/SVG render yerine güvenli opaque QR payload gösterilir; gerçek QR render paketi sonraki görsel kabul turunda eklenebilir.
