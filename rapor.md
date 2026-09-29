# SosyoSpark — Proje Analiz Raporu (Mantık Hataları ve Yetkilendirme)

- **Tarih:** 2026-09-28
- **Kapsam:** `/opt/sosyospark/app` (pnpm + Turborepo monorepo: `apps/api` NestJS, `apps/web` Next.js, `apps/worker` BullMQ, `packages/*`)
- **Yöntem:** Yalnızca kaynak kod ve migration/şema okuması. Hiçbir dosya değiştirilmedi, kod yazılmadı, mock veri üretilmedi, komutla durum değiştirilmedi. Aşağıdaki her bulgu ilgili dosya:satır kanıtıyla birlikte **elle doğrulandı**.
- **Not:** Bazı bulgular, otomatik taramadan gelen iddiaların doğrulanması sonucu elenmiştir; bu rapor yalnızca doğrulanmış maddeleri içerir. Elenen yanlış pozitifler Bölüm 8'dedir.

---

## 0. Özet ve Öncelik Tablosu

| #   | Bulgu                                                                                                       | Katman                  | Ciddiyet       | Güven                     |
| --- | ----------------------------------------------------------------------------------------------------------- | ----------------------- | -------------- | ------------------------- |
| A1  | `GET /admin/premium/settings` süper admin kontrolü yok                                                      | API yetki               | Orta           | Kesin                     |
| A2  | Governance (topluluk başvuruları) admin uçları geo-scope uygulamıyor                                        | API yetki               | Yüksek         | Yüksek                    |
| A3  | Moderation denetim kaydı (`/admin/audit`) kapsamsız, finans olaylarını da döndürüyor                        | API yetki               | Orta           | Yüksek                    |
| B1  | 30 günlük konum değişimi kuralı backend'de hiç uygulanmıyor                                                 | İş kuralı               | Yüksek         | Kesin                     |
| B2  | Etkinlik takvimi "hafta" aralığı timezone nedeniyle bir gün kayıyor                                         | İş kuralı               | Orta           | Kesin                     |
| B3  | `district_admin`, il-geneli kampanyayı listede görüp onaylayamıyor                                          | İş kuralı               | Düşük/Orta     | Yüksek                    |
| C1  | BullMQ kuyruğuna hiçbir producer job eklemiyor (ölü kuyruk)                                                 | Worker                  | Düşük          | Kesin                     |
| C2  | Worker'ın `defaultDuePayments`'ı API'nin `markPaymentDefault`'undan farklı; ödeme default'u state'i bozuyor | Worker                  | Yüksek         | Yüksek                    |
| D1  | TR/EN locale rota tablosunda 4 kırık yol (404)                                                              | Web                     | Orta           | Kesin                     |
| D2  | EN admin "event-hosting" etiket sözlükleri boş (ham enum görünür)                                           | Web                     | Düşük          | Kesin                     |
| D3  | `AdminShell` süper-admin kapısı nav ile tutarsız (finance/hosting)                                          | Web yetki (UI)          | Düşük          | Kesin                     |
| D4  | Geçersiz locale "soft-404" (HTTP 200)                                                                       | Web                     | Düşük          | Kesin                     |
| D5  | EN/DE e-posta doğrulama yönlendirmesi Türkçe sayfaya gidiyor                                                | Web                     | Düşük          | Kesin                     |
| E1  | `FINANCE_ENCRYPTION_KEY` production'da zorunlu değil; bilinen dev anahtarına düşüyor                        | Yapılandırma            | Yüksek         | Kesin                     |
| E2  | İyzico dışı sağlayıcı webhook'u doğrudan-satın-alma amaçlarını "ödedi" sayıp ürün teslim etmiyor            | Finans (config'e bağlı) | Orta           | Orta                      |
| E3  | Rol sorgularında `revoked_at` filtresi tutarsız + şema/migration drift'i                                    | Şema notu               | Düşük          | Kesin (şu an sömürülemez) |
| E4  | `MemberAccountGuard` auth yokken "member" varsayıp geçiriyor                                                | Savunma derinliği       | Düşük (latent) | Kesin                     |
| E5  | `readSessionToken` `__Host-` olmayan alternatif çereze düşüyor                                              | Savunma derinliği       | Düşük (latent) | Kesin                     |

---

## 1. Yetkilendirme Bulguları (API)

### A1 — `GET /admin/premium/settings` için süper admin kontrolü yok (Orta, Kesin)

- **Kanıt:**
  - `apps/api/src/premium/premium.controller.ts:70-75` → `@Get('settings')` yalnızca `@UseGuards(SessionGuard)` taşıyor ve `this.premium.settings()` çağırıyor.
  - `apps/api/src/premium/premium.service.ts` `settings()` (satır ~247) gövdesinde **hiçbir** `assertSuperAdmin` yok. Aynı sınıftaki `updateSettings` (satır ~258) ve `updatePlan` (satır ~274) `await this.assertSuperAdmin(actorUserId)` yapıyor.
- **Neden hata:** Uç yalnızca oturum istiyor. Herhangi bir giriş yapmış üye `standardGroupCreationLimit`, `premiumGroupCreationLimit`, `standardPostMediaLimit`, `premiumPostMediaLimit`, `showcaseEnabled` değerlerini okuyabilir. Aynı controller'daki `GET /admin/premium/plans` dolaylı olarak `updateSettings` üzerinden korunuyor — tutarsızlık açık.
- **Tetikleme:** Herhangi bir üye oturumuyla `GET /api/v1/admin/premium/settings` → 200 ve admin yapılandırma değerleri.
- **Not:** Hassas finans verisi değil; etki "yapılandırma sızıntısı" düzeyinde. Yine de admin uçlarının tutarlı biçimde korunması beklenir.

### A2 — Governance admin uçları geo-scope uygulamıyor (Yüksek, Yüksek güven)

- **Kanıt:**
  - `apps/api/src/governance/governance.service.ts:135` (`adminList`), `:150` (`approve`), `:190` (`reject`), `:239` (`adminAssign`): hepsi yalnızca `this.assertAdmin(scope)` çağırıyor; `ViewerScope.adminProvinceId/adminDistrictId` sorguya geçmiyor.
  - `apps/api/src/governance/governance.repository.ts:199` (`listPendingForAdmin`) ve `:216` (`findApplicationByPublicId`): gövdede province/district filtresi **yok**.
  - `assertAdmin` (`governance.service.ts:304`) yalnızca `standard_user`'ı reddediyor; `province_admin`/`district_admin` serbest.
  - **Karşı-kanıt (kuralın var olması gerektiğine dair):** `apps/api/src/moderation/moderation.service.ts:1144` `communityApplicationScopeWhere(scope)` fonksiyonu aynı veri için il/ilçe kapsamını doğru uyguluyor. Yani kapsam bu kaynak için tanımlı; governance tarafında uygulanmamış.
- **Neden hata:** Bir ilin `province_admin`'i başka ildeki topluluk rol başvurularını listeleyip (başvuran PII'si: ad, gerekçe, il/ilçe) onaylayabilir/reddedebilir; `adminAssign` ile kapsam dışı il/ilçeye temsilci atayabilir.
- **Tetikleme:** A ilindeki `province_admin`, B iline ait bir başvurunun `publicId`'siyle `POST /api/v1/admin/community-applications/:publicId/approve` çağırır → kapsam kontrolü olmadan çalışır.
- **Güven:** Kod kanıtı kesin. "Kasıtlı mı" kısmı belirsiz; ancak moderation'daki karşı-uygulama ve dokümanların kapsam beklentisi nedeniyle boşluk olarak değerlendirildi.

### A3 — Moderation denetim kaydı kapsamsız (Orta, Yüksek güven)

- **Kanıt:** `apps/api/src/moderation/moderation.service.ts:727` (`auditEvents`): `admin_audit_events` ile `finance_admin_audit_events` birleştiriliyor; sorguda province/district filtresi **yok** ve `scope` parametresi yalnızca imzada. `:1140` `assertAdmin` yalnızca `standard_user`'ı eliyor.
- **Neden hata:** Kapsamı dar bir `province_admin`/`district_admin`, tüm platformun (finans dahil) denetim olaylarını görebilir. Aynı serviste `scopeWhere`/`reportScopeWhere`/`sanctionScopeWhere` (satır 1166+) doğru kapsıyor — tutarsızlık.
- **Tetikleme:** `district_admin` ile `GET /api/v1/admin/audit` → başka il/ilçe ve finans olayları döner.

---

## 2. Mantık / İş Kuralı Hataları (Backend)

### B1 — 30 günlük konum değişimi kuralı backend'de hiç uygulanmıyor (Yüksek, Kesin)

- **Kanıt:**
  - `apps/api/src/locations/locations.service.ts:86` (`requestLocationChange`): `findActiveUserLocation(..., true)` ile `current.changedAt` alınıyor ama 30 gün karşılaştırması **yapılmıyor**. Yalnızca "aynı konum" ve "bekleyen istek var mı" kontrol ediliyor.
  - `apps/api/src/locations/locations.service.ts:184` (`approveLocationChangeRequest`): onay yolunda da 30 gün kontrolü yok.
  - 30 gün mantığı yalnızca **okuma yanıtı** için hesaplanıyor: `locations.service.ts:410` (`nextLocationChangeAt`), `:431` (`canChangeLocation`); ayrıca `auth/session.service.ts:431-459`.
  - `LOCATION_CHANGE_WAIT_REQUIRED` hata kodu sözleşmede ve union tipinde tanımlı (`packages/contracts/src/locations.ts:8`, `locations.service.ts:444`) ama **hiçbir yerde fırlatılmıyor**.
- **Beklenen davranış (doküman kanıtı):** `docs/03_DOMAIN_SECURITY_FINANCE.md:592-594` — "`location_changed_at + 30d <= now` değilse reject"; `docs/09_PHASE_05_HANDOFF.md:44-45` — "`changed_at + 30 gün` hesabını uygular … `LOCATION_CHANGE_WAIT_REQUIRED` … reddedilir". AGENTS.md: "Ürün kuralları yalnız UI'da uygulanmaz; backend enforcement zorunludur."
- **Neden hata:** Kural yalnızca UI'da (`canChangeLocation`) var. API doğrudan çağrılırsa (veya UI göz ardı edilirse) 30 gün dolmadan yeni konum değişim talebi açılır; admin onaylarsa değişiklik gerçekleşir.
- **Tetikleme:** Son değişimden hemen sonra `PATCH /api/v1/profile/location` → yeni talep; admin onayı → 30 gün dolmadan değişim.
- **Güven:** Kesin (kod yolu ve doküman beklentisi net).

### B2 — Etkinlik takvimi "hafta" aralığı timezone nedeniyle yanlış (Orta, Kesin)

- **Kanıt:** `apps/api/src/events/events.service.ts:1386` (`istanbulWeekStart`):
  ```
  const start = istanbulDayStart(date);        // 00:00 +03:00 → UTC'de önceki gün 21:00
  const weekday = (start.getUTCDay() + 6) % 7; // getUTCDay() bir gün geri kaymış
  return addHours(start, -24 * weekday);
  ```
  `istanbulDayStart` (`:1376`) günü `+03:00` ile kurduğu için `Date`'in UTC günü her zaman bir öncekidir; `getUTCDay()` bir gün eksik döner. Örnek: Pazartesi 28/09/2026 → hafta başlangıcı 22/09/2026 (Salı) döner; doğrusu 28/09/2026 (Pazartesi).
- **Neden hata:** `calendarBounds` (`:1367-1369`) bu başlangıcı `from` yapıp `+7 gün` aralık kuruyor → "week" filtresi Salı→Salı penceresi gösterir; Pazartesi günleri neredeyse bir hafta geriye kayar.
- **Tetikleme:** Takvim ekranında `week` filtresi (`apps/web/src/features/calendar/calendar-page.tsx:22` filtre listesinde `week` var) → özellikle Pazartesi günleri yanlış aralık.

### B3 — `district_admin` il-geneli kampanyayı görüp onaylayamıyor (Düşük/Orta, Yüksek güven)

- **Kanıt:**
  - `apps/api/src/campaigns/campaigns.service.ts:499` (`pending`): district_admin için `coalesce(pc.district_id, ${scope.adminDistrictId}) = ${scope.adminDistrictId}` → il-geneli (`district_id` null) kampanyalar listeye **dahil**.
  - `apps/api/src/campaigns/campaigns.service.ts:689` (`requireReviewable`): `canAdminModerateOrganization(scope, { provinceId, districtId: row.district_id ?? row.province_id })`. İl-geneli kampanyada `districtId` = `province_id` olur; district_admin için `adminDistrictId === province_id` hiç sağlanmaz → `CAMPAIGN_NOT_FOUND` (404).
- **Neden hata:** Listede görünen bir kayıt onaylanamıyor/reddedilemiyor. Güvenlik açığı değil (fazla yetki verilmiyor), işlevsel tutarsızlık.
- **Tetikleme:** district_admin `pending` listesinde il-geneli kampanyayı görür → onaylamayı dener → 404.

---

## 3. Worker (BullMQ)

### C1 — Kuyruğa hiçbir producer job eklemiyor (Düşük, Kesin)

- **Kanıt:** `apps/worker/src/main.ts:50-67` `new Worker('sosyospark-auctions', ...)` ile `auction.close_due` ve `auction.payment_deadline_due` işlerini dinliyor. Tüm repo taramasında bu kuyruğa `new Queue(...).add(...)` yapan **hiçbir producer yok** (yalnızca worker'ın kendisi ve `health-check.ts`'teki consumer'sız `sosyospark-health`).
- **Neden hata:** Kuyruk/iş adları ölü kod. İşlevsellik `setInterval(..., 60_000)` reconciliation'a (`main.ts:69-91`) bağlı. Yani çalışan bir mekanizma var, ancak kuyruk üzerinden retry/backoff/idempotency yolu hiç işlemiyor.
- **Etki:** Düşük (interval aynı DB işini yapıyor), ancak tasarım ile uygulama uyuşmuyor.

### C2 — Worker'ın `defaultDuePayments`'ı API sürümünden farklı (Yüksek, Yüksek güven)

- **Kanıt:**
  - Worker: `apps/worker/src/main.ts:128-156` (`defaultDuePayments`) yalnızca obligation/bid/auction durumunu, penalty ve history'yi yazıyor.
  - API: `apps/api/src/auctions/auctions.service.ts:689-727` (`markPaymentDefault`) **ek olarak**:
    - `update auction_bids set status='submitted' where auction_id=... and status='not_selected'` (`:707-710`)
    - `update event_host_provisional_winners set state='cancelled', payment_state='failed' ...` (`:712-718`)
  - İlgili kural: `selectHost` teklifin `status === 'submitted'` olmasını zorunlu kılıyor (`apps/api/src/event-hosting/event-hosting.service.ts:945-948`); `resetRoundAfterWinnerWithdrawal` de aynı "not_selected → submitted" resetini yapıyor (`:1459-1462`).
- **Neden hata:** Üretimde ödeme default'u worker (interval) tetiklediği için diğer teklifler `not_selected` kalır → admin `select-winner` çağırdığında "Offer is not selectable" alır; provisional winner `payment_pending` durumunda asılı kalır. Testler API sürümünü çağırdığı için (`auctions.integration.test.ts`) bu fark yakalanmıyor.
- **Tetikleme:** `payment_pending` bir ihalede `due_at` geçer → worker reconciliation default eder → admin farklı bir teklifi seçmeye çalışır.

---

## 4. Web (Next.js)

### D1 — Locale rota tablosunda 4 kırık yol (Orta, Kesin)

- **Kanıt (`apps/web/src/features/auth/routes.ts`):**
  - `:134` `tr.myBids: '/ihalelerim'` → `src/app/ihalelerim` **yok** (yalnızca `src/app/ihaleler` var). EN/DE karşılıkları mevcut; yalnız TR kırık.
  - `:132` `tr.walletBankTransfer: '/cuzdan/havale-bildirimi'` → gerçek dizin `src/app/cuzdan/banka-transferi`. Kırık (şu an çağıran bulunamadı, latent).
  - `:213` `en.followingOrganizations: '/en/following-organizations'` → gerçek dizin `src/app/en/following`. Kırık.
  - `:138` `tr.organizationRedeem: '/kuruluslarim/:publicId/kampanyalar/kullan'` → gerçek dizin `.../kampanyalar/kod`. Kırık.
  - Ek: `apps/web/src/features/operator/operator-links.tsx:53` `myBidsPath` TR için `/tekliflerim` döndürüyor — bu da var olmayan bir yol. Aynı kavram için iki farklı kırık TR yolu.
- **Tetikleme (çağıranlar):**
  - `apps/web/src/features/feed/notifications-page.tsx:126` `auction_result` bildirimi → TR'de `/ihalelerim` → 404.
  - `apps/web/src/features/organizations/organizations-pages.tsx:422` → EN'de `/en/following-organizations` → 404.
  - `apps/web/src/features/operator/operator-links.tsx:87` `organizationRedeemPath` → `.../kullan` → 404.

### D2 — EN admin "event-hosting" etiketleri boş (Düşük, Kesin)

- **Kanıt:** `apps/web/src/features/event-hosting/event-hosting-pages.tsx`:
  - `statusLabel` içinde `en: {}` (satır ~1208 civarı),
  - `paymentLabel` içinde `en: {}` (satır ~1237 civarı),
  - `adminPaymentLabel` EN sözlüğünde `not_required` eksik (satır ~1153).
- **Neden hata:** TR/DE dolu iken EN boş; `labels[status] ?? status` fallback'i ekrana ham enum değerini basar. Aynı yardımcılar çok sayıda admin görünümünde kullanılıyor.
- **Tetikleme:** `/en/admin/event-hosting` sayfasında statü/ödeme kolonları ham değer gösterir.

### D3 — `AdminShell` süper-admin kapısı nav ile tutarsız (Düşük, Kesin)

- **Kanıt:** `apps/web/src/features/admin/admin-shell.tsx:39` yalnızca `systemMessages` ve `ads` için `super_admin` kontrolü yapıyor. Oysa nav tanımı `apps/web/src/features/admin/admin-nav.tsx` şu anahtarları `superAdminOnly: true` işaretliyor: `hosting` (`:115`), `ads` (`:122`), `finance` (`:130`), `financeEft` (`:131`), financeProviders (`:136`), systemMessages (`:149`). Sayfalar `active="finance"`/`active="hosting"` geçiyor (örn. `src/app/yonetim/finans/page.tsx:6`, `src/app/yonetim/ev-sahipligi/page.tsx:6`).
- **Neden hata:** Süper admin olmayan bir platform admini doğrudan URL ile finans/ev-sahipliği konsol kabuğunu açabilir (nav öğesi gizli ama rota yasaklı değil). **Veri sızıntısı beklenmez** — API tarafı `assertFinanceAdmin`/`requireSuperAdmin` ile korunuyor. UI tutarlılık bulgusudur.

### D4 — Geçersiz locale "soft-404" (Düşük, Kesin)

- **Kanıt:** `apps/web/src/middleware.ts:27-30` desteklenmeyen 2 harfli önek için `/not-found-locale`'a `rewrite` yapıyor; `rewrite` HTTP 200 döner.
- **Neden hata:** Arama motorları/istemciler gerçek 404 göremez (soft-404).

### D5 — EN/DE e-posta doğrulama yönlendirmesi TR sayfasına gidiyor (Düşük, Kesin)

- **Kanıt:** `apps/web/src/features/auth/routes.ts:184` ve `:272` en/de `emailVerification` → `/eposta-dogrula`. İlgili sayfa `apps/web/src/app/eposta-dogrula/page.tsx` sabit `getMessages('tr')` ve `locale="tr"` kullanıyor.
- **Tetikleme:** EN/DE dilinde kayıt olup doğrulama adımına geçmek → Türkçe sayfa.

### D6 — Kullanılmayan koruma yardımcıları (Düşük, Kesin)

- **Kanıt:** `apps/web/src/features/auth/routes.ts` içindeki `isProtectedPath`/`isAuthPublicPath` yalnızca `routes.test.ts`'te referanslı; middleware veya guard'larda kullanılmıyor. Merkezi rota koruması olduğu izlenimi veriyor ama gerçek koruma sayfa-başı guard'lara bağlı.

---

## 5. Yapılandırma / Şema Notları

### E1 — `FINANCE_ENCRYPTION_KEY` production'da zorunlu değil (Yüksek, Kesin)

- **Kanıt:** `packages/config/src/schemas.ts:117`:
  ```
  FINANCE_ENCRYPTION_KEY: nonEmpty.min(32).default('development-finance-envelope-key-change-me'),
  ```
  `superRefine` içinde production için bu alan zorunlu kılınmıyor (yalnızca `RESEND_API_KEY`, `APP_ORIGIN`, `IYZICO_*` kontrol ediliyor). `.env.example` içinde bu değişken **hiç yok**.
- **Kullanım:** `apps/api/src/finance/finance.service.ts:1439` (`encryptCredentials`) ve `:1454` (`decryptCredentials`) — ödeme sağlayıcı kimlik bilgileri (PayTR/Shopier/iyzico anahtarları) AES-256-GCM ile bu anahtardan türetilen anahtarla şifreleniyor.
- **Neden risk:** Production'da değişken set edilmezse uygulama bilinen, kamuya açık geliştirme anahtarıyla şifreleme yapar; sağlayıcı sırları bu anahtarla korunmuş olur. Fail-fast beklenirken sessiz fallback var.

### E2 — İyzico dışı webhook doğrudan-satın-alma amaçlarını "ödedi" sayıyor (Orta, Orta güven — config'e bağlı)

- **Kanıt:**
  - `apps/api/src/finance/finance.service.ts:903` (`handleWebhook`): `wallet_topup` engelliyor; succeeded durumda geliri `platform_revenue`'ya yazıyor ve `payment_intents.status='succeeded'` yapıyor. Ürün teslimi yalnızca `auction_obligation` için var (`:993+`); `premium_purchase`/`participation_purchase`/`ad_purchase` için teslim kodu **yok**.
  - `apps/api/src/finance/finance.service.ts:727` (`createPaymentIntent`): yalnızca `wallet_topup` engelli; sağlayıcı↔amaç kısıtı yok.
  - `packages/contracts/src/finance.ts:166-172`: `provider === 'iyzico' && purpose !== 'wallet_topup'` yasak; iyzico dışı sağlayıcılarda `purpose` serbest.
- **Neden risk:** Doğrudan satın almalar tasarım gereği yalnızca iyzico (`direct-purchases.service.ts` provider sabit). paytr/shopier etkinleştirilirse, genel uç üzerinden `premium_purchase` amaçlı intent oluşturulup ödeme yapılabilir; para alınır, ürün verilmez. Sağlayıcılar varsayılan olarak kapalı (`payment_provider_configs.enabled=false`), bu yüzden config'e bağlı.

### E3 — Rol sorgularında `revoked_at` filtresi tutarsızlığı + şema/migration drift'i (Düşük, Kesin — şu an sömürülemez)

- **Kanıt:**
  - Yalnızca `active = true`: `apps/api/src/auth/session.service.ts:262-265`, `apps/api/src/locations/locations.repository.ts:134`.
  - `active = true and revoked_at is null`: `apps/api/src/common/require-super-admin.ts:9`, `moderation/admin-users.service.ts:84`, `ads/ads.service.ts:683`, `premium/premium.service.ts:339`, `finance/finance.service.ts:1402`.
- **Neden şu an güvenli:** `packages/database/drizzle/0005_phase_09_groups.sql:31` kısıtı: `platform_roles_revoked_active_chk CHECK ((active = true AND revoked_at IS NULL) OR (active = false))`; sonraki migration'larda düşürülmüyor → `active=true ⇒ revoked_at IS NULL`.
- **Drift:** `packages/database/src/schema.ts` içindeki `platformRoleAssignments` tanımı (~960-993) bu kısıtı içermiyor (yalnızca `scope_chk` ve `no_self_assign_chk`). Şema ile migration ayrışıyor; ileride kısıt kaldırılır veya şemadan üretim yapılırsa `active`-only sorgular iptal edilmiş rolleri kabul edebilir. Ayrıca mevcut kodda `platform_role_assignments.revoked_at`'i set eden bir yazıcı bulunamadı (rol iptali yolu yok).

### E4 — `MemberAccountGuard` auth yokken "member" varsayıyor (Düşük, latent)

- **Kanıt:** `apps/api/src/auth/account-kind.guard.ts:11` → `const kind = request.auth?.user.accountKind ?? 'member';` — `request.auth` yoksa `kind='member'` olur ve guard **geçirir**.
- **Neden risk:** `SessionGuard` bir route'ta atlanır da yalnızca `MemberAccountGuard` kalırsa kimliksiz istek geçer. Şu an tüm controller'lar ayrıca `SessionGuard` taşıdığı için sömürülebilir değil; savunma-derinliği zafiyeti. `SessionGuard` mevcutken guard zaten `request.auth` dolu olur.

### E5 — `readSessionToken` alternatif çereze düşüyor (Düşük, latent)

- **Kanıt:** `apps/api/src/auth/cookie.ts:54-66`: birincil çerez yoksa `sessionCookieName(!secure)` adına (dev adı `sosyospark_session`) düşüyor. `secure=true` iken bile `__Host-` koruması olmayan ada bakılıyor.
- **Neden risk:** `__Host-` öneki alt alan adlarından set edilmeye karşı korur; alternatif ad bu korumadan yoksun. Ancak token HMAC ile doğrulandığı için geçerli bir token gerekir; session fixation etkisi sınırlı. `clearSessionCookie`'nin iki adı da temizlemesi tutarlı.

### E6 — Mesafeli satış sözleşmesi sayfasında kullanıcıya görünen "TODO:" metinleri (Bilgi)

- **Kanıt:** `apps/web/src/features/legal/purchase-summary.tsx:21,45` doldurulmamış alanlar için `TODO: ...` döndürüyor; `apps/web/src/app/mesafeli-satis-sozlesmesi/page.tsx:38` `<PurchaseSummary />`'yı veri olmadan render ediyor.
- **Not:** Sayfa "taslak" olarak işaretli (`LegalDraftNotice`) ve metin alanların ödeme sırasında doldurulacağını belirtiyor. Bu nedenle kasıtlı bir yer tutucu olabilir; yine de son kullanıcıya ham "TODO:" görünmesi ürün açısından istenmeyen bir görünümdür.

---

## 6. Doğrulanan Sağlam Noktalar (Bulgu Değil)

- **Finans bütünlüğü:** Tüm parasal alanlar BIGINT kuruş (`auction_bids.amount_kurus`, `ledger_entries.amount_kurus`, `payment_intents.amount_kurus` vb.); float yok. Çift taraflı ledger dengeli entry zorunlu (`finance.service.ts:446` `assertBalanced`), hesap yazılabilirlik kontrolü (`:463`), idempotency unique index + reversal-once kısıtı mevcut.
- **Webhook doğrulama:** PayTR HMAC-SHA256 imza + `timingSafeEqual` (`payment-providers.ts:53-78`); iyzico `verifyWebhookSignatureV3` (`iyzico-provider.ts:210`); Shopier bilinçli olarak yapılandırılmamış (`payment-providers.ts:97-99`).
- **Session güvenliği:** Token `randomBytes` + HMAC-SHA256 hash, `timingSafeEqual`; idle+absolute TTL ve `last_seen` throttle doğru (`auth/lib/session-expiry.ts`). E-posta doğrulama/şifre sıfırlama/şifre değiştirme diğer oturumları iptal ediyor.
- **OriginGuard:** Durum değiştiren tüm auth/uygulama uçlarında mevcut; webhook/callback uçları bilinçli guard'sız ve imza ile korunuyor.
- **IDOR/sahiplik:** posts, stories (`stories.service.ts:197` viewers yalnız sahibe), notifications/system-messages (`recipient_user_id = userId`), messaging (`requireParticipant`), group-chat (`requireMembership`), saved, showcase konuşmaları (`buyer_user_id`/`seller_user_id`), organizations/events/groups politikaları sahiplik/kapsam kontrolü yapıyor.
- **Moderation kapsamı:** `scopeWhere`/`reportScopeWhere`/`sanctionScopeWhere`/`communityApplicationScopeWhere` doğru; dashboard EFT'yi süper admin'e maskeliyor (`moderation.service.ts:91`); `permanent_closure` süper admin gerektiriyor (`:457`).
- **Passport paylaşımı:** `shareId` CSPRNG UUIDv4, `passport_share_enabled = true` şartı, açık allowlist DTO, `noindex` başlıkları (`passport-share.service.ts`, `passport.repository.ts:166-199`).
- **Service worker:** Yalnızca `PRECACHE_URLS` içindeki yollar cache'leniyor; `cache.put` bu listeyle kapılı; `/api/` network-only → AGENTS.md'nin "authenticated/finans/admin/QR/ödeme cache'lenmez" kuralına uygun (`apps/web/public/sw.js`).
- **Web admin sayfaları:** `AdminShell` sunucu tarafında `requireAuth` + `isPlatformAdmin` ile kapılı; `AuthenticatedAppShell` `accountKind !== 'member'` kontrolünü her durumda yeniden uyguluyor (`authenticated-app-shell.tsx:33-46`).
- **Demo seed/clean:** Yalnızca CLI; production'da fail-closed (`demo-env.ts`, `run-demo-seed.ts`, `run-demo-clean.ts`).

---

## 7. İncelenip Elenen Yanlış Pozitifler

Bu maddeler otomatik taramada "bulgu" olarak geldi, ancak **elle doğrulama sonucu geçersiz** bulundu; koda dahil edilmemelidir:

1. **`sealedBidOpenDecision` override'ı yok sayıyor** (`event-hosting.policy.ts:117`): Bu **kasıtlı** davranış. `apps/api/src/event-hosting/event-hosting.policy.test.ts:121` testi açıkça "does not allow a super admin to bypass the hard participant threshold" diyor. Kullanılmayan `adminOverride`/`isSuperAdmin`/`reason` parametreleri ve `overrideAudited` dalı ölü kod olsa da, davranış fail-closed olarak test edilmiş — hata değil.
2. **`AuthenticatedAppShell`'in `user` prop'u `requireMember`'ı atlıyor**: Yanlış. `apps/web/src/features/shell/authenticated-app-shell.tsx:33-46`, `providedUser` verilse bile `user.accountKind !== 'member'` kontrolünü ayrıca çalıştırıp operatörü yönlendiriyor.
3. **`canViewGeoScopedResource` admin rollerinde kişisel konumu kullanıyor** (`viewer-scope.ts:26`): Latent; üretimde çağrı kanıtı yok (yalnızca test). Şu an etkisiz.
4. **`assertCanSanctionTarget` yalnızca super_admin hedefleri koruyor** (`moderation.service.ts:1065`): Eş-düzey admin yaptırımı engellenmiyor ama hedef kapsamı `targetUserForAdmin` ile zaten zorlanıyor; düşük risk, bulgu olarak sayılmadı.

---

## 8. Önerilen Öncelik Sırası (kod yazmadan, yalnızca yönlendirme)

1. **B1** (30 gün kuralı backend enforcement) ve **C2** (worker/API default farkı) — üretim davranışını doğrudan etkileyen işlevsel/veri tutarlılığı hataları.
2. **A2** (governance geo-scope) ve **A3** (audit kapsamı) — yetki kapsamı boşlukları.
3. **E1** (`FINANCE_ENCRYPTION_KEY` production zorunluluğu) — yapılandırma sertleştirmesi.
4. **A1**, **B2**, **B3**, **D1** — orta öncelikli tutarlılık/işlev hataları.
5. **C1**, **D2-D6**, **E2-E6** — düşük öncelikli temizlik/savunma-derinliği.

---

## 9. Sınırlar ve Yöntem Notu

- Bu rapor **statik kod okumasına** dayanır; hiçbir test çalıştırılmadı, hiçbir servis ayağa kaldırılmadı, veritabanı sorgulanmadı.
- Güven seviyeleri: "Kesin" = kod yolu doğrudan kanıtlandı; "Yüksek" = kod kanıtı net, niyet belirsiz; "Orta" = config/ortam koşuluna bağlı; "Düşük/latent" = şu an erişilemez, savunma-derinliği.
- Bu analiz kapsamında **hiçbir dosya değiştirilmedi**; yalnızca bu rapor (`rapor.md`) oluşturuldu.
