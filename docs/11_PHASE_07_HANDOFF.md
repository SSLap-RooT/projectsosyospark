# SosyoSpark — Aşama 07 Handoff

**Aşama:** 07 — Beğeniler ve yorumlar  
**Durum:** REVIEW_REQUIRED

## 1. Migration

- **Ad:** `0003_abnormal_hannibal_king`
- **Dosya:** `packages/database/drizzle/0003_abnormal_hannibal_king.sql`
- **Strateji:** Forward-only; önceki migration dosyaları değiştirilmedi.
- **Uygulama:** `pnpm db:migrate`

## 2. Beğeni Veri Modeli

`post_likes`:

- `id`, `post_id`, `user_id`, `created_at`
- `post_likes_post_user_uidx`: aynı kullanıcı aynı gönderiyi yalnız bir kez beğenebilir.
- `post_likes_post_id_idx`, `post_likes_user_id_idx`

Unlike sırasında satır hard delete edilir. Bu fazda beğeni, geri alınabilir düşük riskli kullanıcı tercihi olarak ele alındı; finansal kayıt veya moderasyon/audit olayı değildir. İleride bildirim/audit gereksinimi doğarsa append-only interaction event tablosu ayrıca eklenmelidir.

## 3. Yorum Veri Modeli

`post_comments`:

- `id`, `public_id`, `post_id`, `author_user_id`, `client_mutation_id`, `body`
- `status`: `published | deleted | hidden`
- `edited_at`, `deleted_at`, `created_at`, `updated_at`
- Boş yorum DB check ve contracts doğrulamasıyla reddedilir.
- Maksimum yorum uzunluğu `POST_COMMENT_BODY_MAX_LENGTH = 1000`.
- Kullanıcı silmesi soft-delete yapar; `hidden/deleted` yorumlar normal listelerde dönmez.
- Yorum içeriği uygulama loglarına yazılmaz; request logları path/status/requestId seviyesinde kalır.

Duplicate submit için `clientMutationId` kullanılır; aynı post/author/clientMutationId kombinasyonu unique partial index ile idempotent olur.

## 4. ViewerScope Güvenliği

- Like/comment işlemleri önce `LocationsService.buildViewerScope` ile session kullanıcısının aktif konumundan scope üretir.
- Controller client `userId`, `provinceId`, `districtId` kabul etmez.
- URL/query geo değerleri ViewerScope’u değiştirmez.
- Gönderi görünürlüğü `PostsRepository.visibleWhere(scope)` üzerinden korunur; controller içinde ham province/district SQL yoktur.
- Başka il veya uygun olmayan ilçe kapsamındaki gönderilerde like/comment 404 ile reddedilir.
- `deleted` veya `hidden` gönderiye etkileşim yapılamaz.
- Başka kullanıcı yorumunu düzenleme bilgi sızdırmayan not-found yanıtına düşer; silme idempotent ve içerik değiştirmeyen güvenli cevap döndürür.

## 5. Sayaç Yaklaşımı

`posts` tablosuna `like_count` ve `comment_count` eklendi.

- Like/comment create/delete transaction içinde sayaç günceller.
- Idempotent tekrar işlemler sayaçları ikinci kez artırıp azaltmaz.
- Unlike/comment delete decrement işlemleri `GREATEST(count - 1, 0)` ile negatif olamaz.
- DB check constraintleri `posts_like_count_nonnegative_chk` ve `posts_comment_count_nonnegative_chk` negatif sayaçları engeller.
- Integration testlerde gerçek kayıt sayısı ve post response sayaçları birlikte doğrulandı.

## 6. API Endpointleri

- `POST /api/v1/posts/:publicId/like`
- `DELETE /api/v1/posts/:publicId/like`
- `GET /api/v1/posts/:publicId/comments`
- `POST /api/v1/posts/:publicId/comments`
- `PATCH /api/v1/posts/:publicId/comments/:commentPublicId`
- `DELETE /api/v1/posts/:publicId/comments/:commentPublicId`

Feed ve post detail cevaplarına `likeCount`, `commentCount`, `likedByViewer` eklendi. Tüm authenticated post/feed/comment etkileşim cevapları `Cache-Control: no-store` kullanır.

## 7. Cursor Pagination

Yorum listesi cursor pagination kullanır:

- Sıralama: `created_at desc`, `public_id desc`
- Cursor payload: version, `createdAt`, `publicId`
- Geçersiz cursor `COMMENTS_CURSOR_INVALID` ile reddedilir.
- Integration testte duplicate/kayıp yorum olmadan sayfalama doğrulandı.

## 8. Web Davranışı

Mevcut gönderi kartları gerçek API ile genişletildi:

- Beğen / beğeniyi kaldır, optimistic update ve hata rollback.
- Beğeni ve yorum sayıları.
- Yorumları aç/kapat.
- Loading, empty, error ve daha fazla yorum yükleme durumları.
- Yorum oluşturma, duplicate submit önleme, kendi yorumunu düzenleme/silme.
- TR/EN/DE metinleri eklendi.
- CSS mevcut feed kart düzenini koruyacak şekilde küçük eklerle genişletildi; 320px temel kullanım için butonlar wrap eder.

## 9. Gerçek Test Sonuçları

- `pnpm db:migrate` — geçti. İlk sandbox denemesi `tsx` IPC izni nedeniyle `EPERM` verdi; onaylı dış sandbox koşusunda migration uygulandı.
- `pnpm --filter @sosyospark/contracts test:unit` — geçti, 3 dosya / 11 test.
- `pnpm --filter @sosyospark/database test:unit` — geçti, 1 dosya / 2 test.
- `pnpm --filter @sosyospark/api test:unit` — geçti, 5 dosya / 19 test.
- `pnpm --filter @sosyospark/web test:unit` — geçti, 14 dosya / 30 test.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/posts/posts.integration.test.ts` — geçti, 1 dosya / 34 test. Sandbox içi ilk deneme PostgreSQL bağlantısında `EPERM` verdi; onaylı dış sandbox koşusunda geçti.
- `pnpm format:check` — geçti.
- `pnpm lint` — geçti, 12 task.
- `pnpm typecheck` — geçti, 12 task.
- `pnpm build` — geçti, 8 task.
- `git diff --check` — geçti.

## 10. Çalıştırılmayan Kontroller

- `pnpm check` çalıştırılmadı; talimat gereği tam check bu fazda istenmedi.
- Browser smoke, screenshot ve ayrıntılı manuel görsel QA çalıştırılmadı.
- Ayrı database integration smoke çalıştırılmadı; migration ve API integration testleri gerçek PostgreSQL üzerinde çalıştı.

## 11. Bilinen Sınırlamalar

- Yalnız düz yorum vardır; yanıt zinciri yoktur.
- Yalnız tek reaction türü vardır: like.
- Bildirim, WebSocket/realtime, mention, repost ve moderasyon paneli yoktur.
- Unlike hard delete kullanır; ileride audit/notification gereksinimi gelirse ayrı append-only event modeli gerekir.
- Comment transaction failure için ayrı fault-injection testi eklenmedi; sayaç tutarlılığı idempotent create/delete ve gerçek kayıt sayımıyla doğrulandı.

## 12. Sonraki Aşama

Aşama 08: arkadaşlık ve işletme/kurum takip altyapısı.
