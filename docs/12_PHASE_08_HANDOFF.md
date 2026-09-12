# SosyoSpark — Aşama 08 Handoff

**Aşama:** 08 — Arkadaşlık, kullanıcı profilleri ve sosyal gizlilik  
**Durum:** REVIEW_REQUIRED

## Kapsam

- Karşılıklı arkadaşlık istekleri, kabul/red/iptal, arkadaşlıktan çıkarma, block/unblock ve mute/unmute API'leri eklendi.
- Public kullanıcı profili API'si e-posta, doğum tarihi, session/auth ve özel konum geçmişi dönmeyecek şekilde tasarlandı.
- Friend-list privacy alanı `public | friends | private` olarak eklendi. Varsayılan `friends` seçildi; ürünün herkese açık profil yaklaşımını korurken arkadaş sayısı/listesi için daha güvenli varsayılan sağlar.
- `friends` post visibility sözleşme, DB enum ve feed görünürlük sorgusuna eklendi.
- TR/EN/DE web route'ları eklendi:
  - TR: `/kullanici/:username`, `/arkadaslar`, `/arkadaslik-istekleri`
  - EN: `/en/user/:username`, `/en/friends`, `/en/friend-requests`
  - DE: `/de/benutzer/:username`, `/de/freunde`, `/de/freundschaftsanfragen`

## Veri Modeli

Migration: `packages/database/drizzle/0004_phase_08_social_privacy.sql`

Yeni tablolar:

- `friend_requests`
- `friendships`
- `user_blocks`
- `user_mutes`

Önemli kurallar:

- Pending friend request için yön bağımsız unique expression index var.
- Friendship çifti `user_low_id` / `user_high_id` sırasıyla saklanır ve unique tutulur.
- Self request/block/mute DB CHECK ile engellenir.
- Kabul transaction içinde request durumunu `accepted` yapar ve friendship'i `on conflict do nothing` ile tekil oluşturur.
- Block işlemi transaction içinde mevcut friendship'i hard delete eder ve pending request'leri `cancelled` durumuna çeker.

## State Saklama Tercihleri

- Friend request kayıtları geçmiş amacıyla saklanır; pending dışı durumlar `accepted | rejected | cancelled` olarak soft state'tir.
- Friendship aktif ilişki tablosudur; arkadaşlıktan çıkarma ve block sırasında hard delete edilir.
- Block ve mute kullanıcı tercihi olarak aktif ilişki tablosudur; unblock/unmute hard delete yapar.
- Finansal/ledger benzeri append-only zorunluluk yoktur; ileride moderasyon/audit gereksinimi doğarsa ayrı append-only social events tablosu eklenmelidir.

## ViewerScope ve Görünürlük

- Arkadaşlık farklı illerde korunur.
- Public profile doğrudan username ile erişilebilir; feed scope genişletilmez.
- Friends-only gönderi için hem ViewerScope geo şartı hem aktif friendship şartı aranır.
- Block ilişkisi varsa post görünürlüğü, like/comment/media erişimi merkezi `PostsRepository.visibleWhere` üzerinden kapanır.
- Controller'larda client `userId`, province/district id veya query geo override kabul edilmez.

## Doğrulama

Geçen hedefli kontroller:

- `pnpm --filter @sosyospark/contracts typecheck`
- `pnpm --filter @sosyospark/database typecheck`
- `pnpm --filter @sosyospark/api typecheck`
- `pnpm --filter @sosyospark/web typecheck`
- `pnpm db:migrate`
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/social/social.integration.test.ts` — 6 test geçti

Ek kontrol:

- `src/posts/posts.integration.test.ts` çalıştırıldı; 34 testten 33 geçti. `stable cursor pagination ordering for equal timestamps` testi mevcut shared test DB'de önceki koşulardan kalan ileri tarihli kayıtlarla çakıştığı için beklenen yeni 5 kaydı ilk üç sayfada bulamadı. Friends visibility değişikliği dışındaki post davranışları geçti.

## Bilinen Sınırlamalar

- Bildirim, realtime, arkadaş önerisi, özel mesaj ve gelişmiş kullanıcı araması bu faz kapsamına alınmadı.
- Public profil sayfası sade işlevsel arayüzdür; ayrıntılı görsel QA yapılmadı.
