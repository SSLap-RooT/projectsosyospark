# SosyoSpark — Aşama 09 Handoff

**Aşama:** 09 — Gruplar, üyelikler ve grup gönderileri  
**Durum:** REVIEW_REQUIRED

## Migration

- **Ad:** `0005_phase_09_groups`
- **Dosya:** `packages/database/drizzle/0005_phase_09_groups.sql`
- **Strateji:** Forward-only; önceki migration dosyaları değiştirilmedi.
- **Uygulama:** `pnpm db:migrate`

## Platform Admin Scope Temeli

`platform_role_assignments` tablosu eklendi:

- Roller: `super_admin`, `province_admin`, `district_admin`
- Scope: super admin global, province admin il scoped, district admin ilçe scoped
- Kullanıcının kendisine rol ataması DB CHECK ile engellenir.
- Aktif rol `LocationsService.buildViewerScope` içinde merkezi olarak okunur.
- Grup onay endpointleri controller içinde geo kontrolü yazmadan `canAdminModerateGroup` policy fonksiyonunu kullanır.

## Grup Durum Makinesi

`groups.status` değerleri:

- `draft`
- `pending_approval`
- `active`
- `rejected`
- `changes_requested`
- `suspended`
- `archived`

Kullanıcı grubu `draft` oluşturur. Owner `submit` ile `pending_approval` durumuna geçirir. Uygun scoped admin `approve`, `reject` veya `request-changes` yapabilir. Her geçiş `group_status_history` tablosuna yazılır.

## Grup Rol ve Üyelik Modeli

`group_memberships` rolleri:

- `owner`
- `admin`
- `moderator`
- `member`

Kullanıcı başına grup içinde tek aktif üyelik partial unique index ile korunur. Join idempotenttir; ayrılan kullanıcı tekrar katılabilir. Son aktif owner ayrılma/removal pathinde engellenir. Owner/admin üye yönetebilir; admin owner ekleyemez veya owner kaldıramaz.

## ViewerScope Davranışı

Grup scope’u client geo idlerinden değil aktif `ViewerScope` değerinden alınır:

- Province group aynı ilin bütün ilçelerinde görünür.
- District group yalnız aynı ilçede görünür.
- Başka il grupları normal kullanıcı listelerinde görünmez.
- URL/query parametreleri scope değiştirmez.

## Grup Post Entegrasyonu

Mevcut `posts`, `post_media`, `post_likes`, `post_comments` sistemi kullanıldı. `posts.group_id` nullable olarak eklendi.

- Ana feed `group_id is null` ile grup postlarını dışarıda bırakır.
- Grup feed’i `GET /groups/:slug/posts` altında kronolojik döner.
- Grup post oluşturma yalnız active grup + active membership ile yapılır.
- Like/comment gibi mevcut post etkileşimleri group post için active membership ister.
- Public active grup postları geo kapsamına uyan kullanıcılar tarafından okunabilir.

## API Endpointleri

Kullanıcı:

- `GET /api/v1/groups/categories`
- `GET /api/v1/groups`
- `POST /api/v1/groups`
- `GET /api/v1/groups/:slug`
- `PATCH /api/v1/groups/:slug`
- `POST /api/v1/groups/:slug/submit`
- `POST /api/v1/groups/:slug/join`
- `DELETE /api/v1/groups/:slug/membership`
- `GET /api/v1/groups/:slug/members`
- `PATCH /api/v1/groups/:slug/members/:username/role`
- `DELETE /api/v1/groups/:slug/members/:username`
- `GET /api/v1/groups/mine`
- `GET /api/v1/groups/:slug/posts`
- `POST /api/v1/groups/:slug/posts`

Admin:

- `GET /api/v1/admin/groups/pending`
- `POST /api/v1/admin/groups/:publicId/approve`
- `POST /api/v1/admin/groups/:publicId/reject`
- `POST /api/v1/admin/groups/:publicId/request-changes`

Tüm cevaplar `Cache-Control: no-store`; mutasyonlar `OriginGuard` kullanır.

## Web Route'ları

TR:

- `/gruplar`
- `/gruplar/olustur`
- `/gruplarim`
- `/gruplar/:slug`
- `/gruplar/:slug/yonet`

EN:

- `/en/groups`
- `/en/groups/create`
- `/en/my-groups`
- `/en/groups/:slug`
- `/en/groups/:slug/manage`

DE:

- `/de/gruppen`
- `/de/gruppen/erstellen`
- `/de/meine-gruppen`
- `/de/gruppen/:slug`
- `/de/gruppen/:slug/verwalten`

Web ekranları gerçek API client kullanır; statik demo grup eklenmedi.

## Gerçek Test Sonuçları

- `pnpm db:migrate` — sandbox içinde `tsx` IPC izni nedeniyle `EPERM`; onaylı dış sandbox koşusunda geçti.
- `pnpm --filter @sosyospark/contracts typecheck` — geçti.
- `pnpm --filter @sosyospark/database typecheck` — geçti.
- `pnpm --filter @sosyospark/api typecheck` — geçti.
- `pnpm --filter @sosyospark/web typecheck` — geçti.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/groups/groups.integration.test.ts` — geçti, 4 test.

## Çalıştırılmayan Kontroller

Bu handoff yazılırken henüz geniş doğrulama komutları tamamlanmamıştı; son raporda güncel durum ayrıca belirtilmelidir.

## Bilinen Sınırlamalar

- Full admin paneli yoktur; yalnız backend approval endpointleri vardır.
- Grup kapak görseli, davet linki, private/secret grup, realtime ve bildirim yoktur.
- Web ekranları sade işlevsel arayüzdür; ayrıntılı görsel QA yapılmadı.
- Kategori seed’i temel ilk listeyle sınırlıdır.

## Sonraki Faz

Aşama 10: etkinlikler, katılım ve QR bilet altyapısı.
