# SosyoSpark — Aşama 06 Handoff

**Aşama:** 06 — Temel ana akış ve gönderiler  
**Durum:** TECHNICAL_ACCEPTANCE_READY

## 1. Migration

- **Ad:** `0002_rare_victor_mancha`
- **Dosya:** `packages/database/drizzle/0002_rare_victor_mancha.sql`
- **Strateji:** Forward-only; `0000` ve `0001` migration dosyaları değiştirilmedi.
- **Uygulama:** `pnpm db:migrate`

## 2. Tablolar

| Tablo                | Amaç                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------ |
| `posts`              | ViewerScope snapshot konumu, body, scope, visibility, status ve soft-delete alanları |
| `post_media`         | Gönderiye bağlanmış görsel medya metadata kayıtları                                  |
| `post_media_uploads` | Post oluşturma öncesi pending upload sahipliği ve cleanup durumu                     |

Önemli constraint/index:

- `posts_public_id_uidx`
- `posts_scope_district_consistency_chk`
- `posts_deleted_status_consistency_chk`
- `posts_feed_province_idx`
- `posts_feed_district_idx`
- `post_media_post_position_uidx`
- `post_media_position_chk`
- `post_media_image_mime_chk`
- `post_media_uploads_owner_status_idx`

## 3. API

| Method | Path                                     |
| ------ | ---------------------------------------- |
| GET    | `/api/v1/feed`                           |
| POST   | `/api/v1/posts`                          |
| GET    | `/api/v1/posts/:publicId`                |
| DELETE | `/api/v1/posts/:publicId`                |
| POST   | `/api/v1/posts/media`                    |
| GET    | `/api/v1/posts/:publicId/media/:mediaId` |

Tüm authenticated feed/post/media cevapları `Cache-Control: no-store` döndürür.

## 4. Güvenlik ve ViewerScope

- Post create sırasında `province_id` / `district_id` istemciden alınmaz; aktif `ViewerScope` snapshot olarak yazılır.
- Controller içinde ham geo SQL yoktur; görünürlük `PostsRepository` içinde `ViewerScope` ile uygulanır.
- Province scope aynı ilin tüm ilçelerine görünür.
- District scope yalnız aynı ilçede görünür.
- Başka il ve başka ilçe negatif testleri geçmiştir.
- ViewerScope olmayan authenticated kullanıcı `LOCATION_REQUIRED` ile reddedilir.
- Soft delete uygulanır; normal kullanıcı hidden/deleted içerik göremez.

## 5. Medya

- Bu fazda yalnız görsel desteklenir: JPEG, PNG, WebP.
- `POST_MEDIA_MAX_BYTES` config/env ile sınırlandırılır.
- MIME allowlist, dosya imzası ve MIME/imza eşleşmesi doğrulanır.
- JPEG/PNG/WebP metadata temizliği uygulanır.
- Storage key rastgele UUID tabanlıdır; kullanıcı dosya adı kullanılmaz.
- Bucket public yapılmaz; medya authenticated API endpointi üzerinden no-store servis edilir.
- Ownership kontrolü post create sırasında yapılır.
- Başarısız create pathinde pending upload `abandoned` olur ve object cleanup çağrılır.

## 6. Web

- TR: `/{provinceSlug}/{districtSlug}`
- EN: `/en/{provinceSlug}/{districtSlug}`
- DE: `/de/{provinceSlug}/{districtSlug}`

Bu route’larda authenticated kullanıcı zorunludur. URL slug’ı aktif kullanıcı konumuyla uyuşmazsa aktif ViewerScope konumuna redirect edilir.

## 7. Teknik Kabul Testleri

Posts integration dosyası:

- `apps/api/src/posts/posts.integration.test.ts`
- 26 test geçti.

Kapsanan başlıklar:

- Text-only ve image-only post oluşturma
- Boş body + boş medya reddi
- 4 görsel kabulü, 5. görsel reddi
- JPEG/PNG/WebP kabulü
- Geçersiz MIME ve MIME/imza uyuşmazlığı reddi
- Client geo id reddi
- ViewerScope yokken ret
- Province/district/başka il görünürlük matrisi
- URL query geo parametrelerinin scope değiştirmemesi
- Cursor pagination kararlı sıralama
- Pagination duplicate/kayıp olmaması
- Own delete ve başkasının gönderisini silememe
- Deleted/hidden içeriklerin feed/detail dışına düşmesi
- Medya ownership
- Storage failure partial post oluşturmama
- Transaction failure orphan pending upload cleanup
- Medya endpointinde geo scope
- no-store header
- Feed limit ve invalid cursor reddi

## 8. Son Doğrulama Sonuçları

Teknik kabul turunda çalıştırılan komutlar ve sonuçları:

| Komut                                                                                                                                                                 | Sonuç                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `pnpm --filter @sosyospark/contracts test:unit`                                                                                                                       | Geçti — 3 dosya, 10 test              |
| `pnpm --filter @sosyospark/database test:unit`                                                                                                                        | Geçti — 1 dosya, 2 test               |
| `pnpm --filter @sosyospark/api test:unit`                                                                                                                             | Geçti — 5 dosya, 19 test              |
| `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/posts/posts.integration.test.ts` | Geçti — 1 dosya, 26 test              |
| `pnpm --filter @sosyospark/web test:unit`                                                                                                                             | Geçti — 13 dosya, 27 test             |
| `pnpm format:check`                                                                                                                                                   | Geçti                                 |
| `pnpm lint`                                                                                                                                                           | Geçti — 12 task                       |
| `pnpm typecheck`                                                                                                                                                      | Geçti — 12 task                       |
| `pnpm build`                                                                                                                                                          | Geçti — 8 task                        |
| `git diff --check`                                                                                                                                                    | Geçti                                 |
| `pnpm db:status`                                                                                                                                                      | Geçti — 13 tablo, 3 applied migration |

`pnpm check`, browser smoke, screenshot ve ayrıntılı görsel QA bu teknik kabul turunda
istenmediği için çalıştırılmadı.
