# SosyoSpark — Phase 16 Handoff

**Aşama:** 16 — Bildirimler, realtime ve son sosyal özellikler  
**Durum:** FINAL_REVIEW

## Migration

- **Ad:** `0012_phase_16_notifications_realtime_social`
- **Dosya:** `packages/database/drizzle/0012_phase_16_notifications_realtime_social.sql`
- `pnpm db:migrate` development/integration PostgreSQL üzerinde başarıyla uygulandı.
- `pnpm db:status` sonucunda migration `12` applied göründü.
- Phase 16 tabloları doğrulandı: `notifications`, `notification_preferences`, `post_polls`, `post_poll_options`, `post_poll_votes`, `content_mentions`, `stories`, `story_media`, `story_views`.
- `posts.kind` ve `posts.original_post_id` eklendi; repost ilişkisi migration seviyesinde foreign key ile korunuyor.

## Notifications / Realtime

- Notification contract, backend module ve web tüketimi eklendi.
- Desteklenen notification kaynakları: friend request, friend accepted, post like, post comment, mention ve story/realtime invalidation sinyalleri.
- Endpoint'ler recipient-only çalışıyor: list, unread count, mark read, mark all read ve preferences.
- Authenticated notification cevaplarında `Cache-Control: no-store` korunuyor.
- Realtime için authenticated SSE stream eklendi: `/api/v1/realtime/stream`.
- REST ve PostgreSQL source of truth olmaya devam ediyor; SSE yalnız invalidation ve lightweight event yayını için kullanılıyor.

## Repost / Poll / Mentions

- Post contract ve API `standard`, `repost`, `poll` türlerini destekliyor.
- Repost görünürlük kontrolü orijinal post erişimi üzerinden yapılıyor; geo, group membership, block ve private scope kaçışı engelleniyor.
- Poll oluşturma ve tekil oy verme akışı eklendi; duplicate vote 409 ile reddediliyor.
- Mention arama, create sırasında mention resolve ve post response içinde mention payload'ları eklendi.
- Like/comment/mention aksiyonları notification üretip feed/count invalidation event'i yayıyor.

## Stories

- Story contract, backend module, media upload ve web story strip/detail akışı eklendi.
- Story media private object storage'da tutuluyor; upload path JPEG/PNG/WebP güvenlik doğrulamasından geçiyor.
- Story görünürlükleri `public` ve `friends` olarak sınırlandı.
- 24 saat expiry query-side authoritative şekilde uygulanıyor.
- ViewerScope, province/district, friendship ve block kontrolleri story list/detail/media/viewer akışlarında korunuyor.
- Story report target desteği moderation target resolver'a eklendi.

## Web

- Feed ekranına notification preview/unread badge, story strip/upload, poll composer/voting, repost action ve mention render desteği eklendi.
- Yeni sayfalar:
  - `/bildirimler`
  - `/hikayeler/[publicId]`
- Feed SSE stream'i notification/feed/story invalidation aldığında ilgili verileri yeniliyor.
- Mock/demo data kullanılmadı; UI gerçek API helper'ları üzerinden çalışıyor.

## Phase 16 Integration

Gerçek PostgreSQL ve MinIO ile son kod üzerinde iki kez geçti:

- `src/phase16.integration.test.ts` — passed, 1 test, 1st final run.
- `src/phase16.integration.test.ts` — passed, 1 test, 2nd final run.

Kapsam: notification recipient/read/unread/read-all/no-store, friend request notification, mention notification, like/comment notification, repost, poll create/vote/duplicate reject, story upload/create/friends/geo/viewers ve cross-province repost denial.

## Regression

- `src/posts/posts.integration.test.ts`, `src/social/social.integration.test.ts`, `src/phase15.integration.test.ts` — passed, 49 tests.
- `src/auth/auth.integration.test.ts`, `src/groups/groups.integration.test.ts`, `src/events/events.integration.test.ts`, `src/organizations/organizations.integration.test.ts`, `src/auctions/auctions.integration.test.ts`, `src/finance/finance.integration.test.ts`, `src/phase14.integration.test.ts` — passed, 51 tests.

## Son Kalite

- `pnpm format:check` — passed.
- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `pnpm build` — passed.
- `pnpm db:status` — passed; migration 12 ve Phase 16 tabloları doğrulandı.
- `git diff --check` — passed.

## Bilinçli Sınırlar

- Realtime fan-out in-process SSE olarak eklendi; multi-replica production fan-out için Redis pub/sub veya broker worker ayrı faz konusu.
- Story expiry query-side authoritative; eski object storage medyalarının fiziksel temizliği için reconciliation/cleanup worker ayrı fazda eklenmeli.
- Push notification, email notification ve mobile native notification bu faz kapsamına alınmadı.
- Browser/screenshot/final visual QA çalıştırılmadı.
- Commit veya push yapılmadı.
