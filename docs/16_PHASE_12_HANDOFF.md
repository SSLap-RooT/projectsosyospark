# SosyoSpark — Aşama 12 Handoff

**Aşama:** 12 — Kapalı teklifli etkinlik ihale sistemi  
**Durum:** TECHNICAL_IMPLEMENTATION_DONE

## Kapsam

- Etkinliğe bağlı kapalı teklifli ihale modeli eklendi.
- İhale oluşturma/açma/kapatma/iptal, manuel kazanan seçimi, manuel EFT teyidi ve payment default akışı super admin ile sınırlandı.
- Business kullanıcıları yalnız ihale gereksinimlerini, kendi uygunluğunu, kendi teklifini/revizyonlarını ve public kazanan adını görebilir.
- Admin teklif listesi ihale açıkken tutar ve işletme eşleşmesini gizler; ihale kapandıktan sonra tam listeyi döndürür.
- Gerçek cüzdan, PayTR, Shopier, dekont upload veya online ödeme webhook’u eklenmedi.

## Migration

- **Ad:** `0008_phase_12_auctions`
- **Dosya:** `packages/database/drizzle/0008_phase_12_auctions.sql`
- `organization_profiles.max_capacity`, amenity kataloğu ve profile amenity bağlantısı eklendi.
- `event_auctions`, `auction_bids`, `auction_bid_revisions`, `auction_payment_obligations`, `auction_penalties`, `auction_status_history` tabloları eklendi.
- Amount alanları kuruş bazlı `BIGINT`; floating point kullanılmadı.
- Amenity seed idempotenttir.

## Backend

- Yeni modül: `apps/api/src/auctions`
- Business endpointleri:
  - `GET /api/v1/auctions`
  - `GET /api/v1/auctions/:publicId`
  - `GET /api/v1/auctions/:publicId/eligibility`
  - `POST /api/v1/auctions/:publicId/bids`
  - `PATCH /api/v1/auctions/:publicId/bids/mine`
  - `DELETE /api/v1/auctions/:publicId/bids/mine`
  - `GET /api/v1/auctions/:publicId/bids/mine`
  - `GET /api/v1/auction-bids/mine`
- Admin endpointleri:
  - `POST /api/v1/admin/auctions`
  - `PATCH /api/v1/admin/auctions/:publicId`
  - `POST /api/v1/admin/auctions/:publicId/open`
  - `POST /api/v1/admin/auctions/:publicId/close`
  - `POST /api/v1/admin/auctions/:publicId/cancel`
  - `GET /api/v1/admin/auctions`
  - `GET /api/v1/admin/auctions/:publicId`
  - `GET /api/v1/admin/auctions/:publicId/bids`
  - `POST /api/v1/admin/auctions/:publicId/bids/:bidPublicId/disqualify`
  - `POST /api/v1/admin/auctions/:publicId/select-winner`
  - `POST /api/v1/admin/auctions/:publicId/payment/confirm-manual`
  - `POST /api/v1/admin/auctions/:publicId/payment/mark-default`

## Worker

- Worker `sosyospark-auctions` queue jobs:
  - `auction.close_due`
  - `auction.payment_deadline_due`
- Ayrıca 60 saniyelik reconciliation geç kalmış close/default kayıtlarını DB source-of-truth üzerinden yakalar.
- Worker logları teklif tutarı veya işletme özel verisi yazmaz.

## Web

TR:

- `/ihaleler`
- `/ihaleler/:publicId`
- `/tekliflerim`
- `/kuruluslarim/:organizationPublicId/ihaleler`
- `/yonetim/ihaleler`
- `/yonetim/ihaleler/olustur`
- `/yonetim/ihaleler/:publicId`

EN/DE karşılıkları da route olarak eklendi.

## Davranış Notları

- Withdraw edilen teklif tekrar açılmaz; aynı profile aynı ihalede yeni aktif teklif oluşturabilir. Eski withdrawn bid append-only korunur.
- Kazanan otomatik en yüksek teklife göre seçilmez; super admin gerekçe ile manuel seçim yapar.
- Ödeme default sonrası selected bid `payment_defaulted` olur, aktif penalty oluşturulur ve ihale `payment_defaulted` durumuna geçer; kalan submitted teklifler yeniden seçime uygundur.

## Doğrulama

- `pnpm exec prettier --write apps/api/src/events/events.integration.test.ts` — yalnız format düzeltmesi uygulandı.
- `pnpm format:check` — geçti.
- `pnpm lint` — geçti.
- `pnpm typecheck` — geçti.
- `pnpm --filter @sosyospark/api typecheck` — geçti.
- `pnpm --filter @sosyospark/web build` — geçti.
- `pnpm build` — geçti.
- `git diff --check` — geçti.
- `pnpm db:migrate` — dış sandbox ile geçti; ancak mevcut integration DB'de Phase 12 tabloları oluşmadı.
- `pnpm db:status` — migration ledger 0008'i applied gösteriyor; gerçek table listesinde `event_auctions`, `auction_bids`, `auction_payment_obligations`, `auction_penalties`, `auction_status_history` ve `organization_profiles.max_capacity` yok.
- Auction integration hedefli run: `bash infrastructure/scripts/run-with-env.sh pnpm --dir apps/api exec vitest run --config vitest.integration.config.ts src/auctions/auctions.integration.test.ts` — dış sandbox ile çalıştı, ancak gerçek DB schema eksikliği nedeniyle auction create 500 döndü.
- DB introspection — `auctionTables: []`, `maxCapacity: []`.
- Mevcut `0008_phase_12_auctions.sql` dosyasını doğrudan replay ederek DB repair denemesi yapılmadı; güvenlik incelemesi açık kullanıcı onayı gerektirdiği için reddetti.
- Web build kök nedeni düzeltildi: `next/font/google` build sırasında Google Fonts fetch ediyordu; dış ağ bağımlılığı kaldırıldı. Ayrıca Next route compiler uyumu için `/kuruluslarim/[organizationPublicId]/ihaleler` klasörü mevcut `[publicId]` segment ailesine taşındı.

## Çalıştırılmayanlar

- Kullanıcı talimatı gereği ayrıntılı görsel QA yapılmadı.
- Browser smoke yapılmadı.
- Full auction acceptance iki ardışık geçişi tamamlanmadı; integration DB Phase 12 schema repair için açık onay gerekiyor.
