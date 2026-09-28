# rapor-fix.md — Bulgu Düzeltme Raporu

Bu rapor, `rapor.md` içindeki doğrulanmış bulguların (A1–E6) adım adım nasıl düzeltildiğini,
hangi kararların alındığını, doğrulama sonuçlarını ve **kapatılamayan/kalan işleri** belgeler.

- **Dal:** `fix/rapor-bulgulari` (taban: `feat/manual-ads-help-broadcasts`, HEAD `9ed24c5`)
- **Commit:** yok — tüm değişiklikler çalışan ağaçta, AGENTS.md gereği commit/push yapılmadı.
- **Deploy:** yok — çalışan API/worker/web süreçlerine (Sep23'ten beri ayakta) dokunulmadı.
- **Veritabanı:** yalnızca `0064_admin_audit_geo_scope.sql` (ileri-yönlü, eklemeli) uygulandı;
  migration reset yapılmadı, hiçbir tablo/veri silinmedi.

---

## 0. Özet Tablo

| Bulgu                                                     | Önem           | Durum                                        | Ana dosya(lar)                                                                                                 |
| --------------------------------------------------------- | -------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| A1 — `/admin/premium/settings` süper admin kontrolü       | Orta           | ✅ Düzeltildi                                | `apps/api/src/premium/premium.{service,controller}.ts`                                                         |
| A2 — Governance admin uçlarında geo-scope                 | Yüksek         | ✅ Düzeltildi                                | `apps/api/src/governance/governance.{service,repository}.ts`                                                   |
| A3 — Denetim kaydı kapsamsız (finance audit + geo-scope)  | Orta           | ✅ Düzeltildi (şema değişikliği + migration) | `apps/api/src/moderation/moderation.service.ts`, `packages/database/drizzle/0064_admin_audit_geo_scope.sql`    |
| B1 — 30 günlük konum değişimi kuralı                      | Yüksek         | ✅ Düzeltildi                                | `apps/api/src/locations/locations.service.ts`                                                                  |
| B2 — Takvim "hafta" aralığı timezone                      | Orta           | ✅ Düzeltildi                                | `apps/api/src/events/events.service.ts`                                                                        |
| B3 — `district_admin` il-geneli kampanya                  | Düşük/Orta     | ✅ Düzeltildi                                | `apps/api/src/campaigns/campaigns.service.ts`                                                                  |
| C1 — Kuyruğa producer yok                                 | Düşük          | ✅ Düzeltildi                                | `apps/worker/src/main.ts`                                                                                      |
| C2 — Worker `defaultDuePayments` sapması                  | Yüksek         | ✅ Düzeltildi                                | `apps/worker/src/main.ts`                                                                                      |
| D1 — 4 kırık locale yolu                                  | Orta           | ✅ Düzeltildi                                | `apps/web/src/features/auth/routes.ts`                                                                         |
| D2 — EN event-hosting etiketleri boş                      | Düşük          | ✅ Düzeltildi                                | `apps/web/src/features/event-hosting/event-hosting-pages.tsx`                                                  |
| D3 — `AdminShell` süper-admin kapısı                      | Düşük          | ✅ Düzeltildi                                | `apps/web/src/features/admin/admin-{nav,shell}.tsx`                                                            |
| D4 — Geçersiz locale soft-404                             | Düşük          | ✅ Düzeltildi                                | `apps/web/src/middleware.ts`                                                                                   |
| D5 — EN/DE doğrulama TR sayfasına gidiyor                 | Düşük          | ✅ Düzeltildi                                | `apps/web/.../auth/*`, `locale/messages.ts`, yeni sayfalar, `apps/api/src/auth/verification-path.ts`           |
| D6 — Kullanılmayan koruma yardımcıları                    | Düşük          | ✅ Düzeltildi                                | `apps/web/src/features/auth/routes{,.test}.ts`                                                                 |
| E1 — `FINANCE_ENCRYPTION_KEY` production'da zorunlu değil | Yüksek         | ✅ Düzeltildi (+operasyonel adım)            | `packages/config/src/schemas.ts`, `.env.example`                                                               |
| E2 — Doğrudan-satın-alma amaçları yanlış yoldan "ödedi"   | Orta           | ✅ Düzeltildi (fail-closed)                  | `apps/api/src/finance/finance.service.ts`                                                                      |
| E3 — `revoked_at` filtresi + şema drifti                  | Düşük          | ✅ Düzeltildi                                | `apps/api/src/auth/session.service.ts`, `locations/locations.repository.ts`, `packages/database/src/schema.ts` |
| E4 — `MemberAccountGuard` auth yokken "member"            | Düşük (latent) | ✅ Düzeltildi                                | `apps/api/src/auth/account-kind.guard.ts`                                                                      |
| E5 — `readSessionToken` alternatif çereze düşüyor         | Düşük (latent) | ✅ Düzeltildi                                | `apps/api/src/auth/cookie.ts`                                                                                  |
| E6 — Kullanıcıya görünen "TODO:" metinleri                | Bilgi          | ✅ Düzeltildi                                | `apps/web/src/features/legal/purchase-summary.tsx`, `app/mesafeli-satis-sozlesmesi/page.tsx`                   |

**Sonuç:** 18/18 doğrulanmış bulgu (A1–E6) düzeltildi; kısmi kalan **yok**.
A3, D5 ve E3 ilk turda kısmi bırakılmıştı; kullanıcı kararları doğrultusunda (A3: "şema değişikliği
ile tam çözüm", D5: "Register DTO'ya opsiyonel `locale` alanı ekle") tam kapatıldı.

**Kapsam kararları (kullanıcı onaylı):** tüm doğrulanmış bulgular (A1–E6) ele alındı; B1 için
dokümanların zorunlu kıldığı 30 gün kuralı uygulandı; E2'de fail-closed (amaçları reddet) seçildi;
E1'de kod düzeltmesi korundu, `.env`'e dokunulmadı.
`rapor.md` Bölüm 7'deki yanlış pozitifler kapsam dışı bırakıldı.

---

## 1. Yetkilendirme (A)

### A1 — `GET /admin/premium/settings` süper admin kontrolü yok → düzeltildi

**Sorun:** Uç yalnızca controller seviyesinde korunuyordu; servis katmanında aktör doğrulanmıyordu,
bu yüzden yetki kontrolü çağrı yoluna bağlıydı.

**Değişiklik:**

- `premium.service.ts`: gövde `private settings()` olarak içselleştirildi; dışa açık
  `settingsForAdmin(actorUserId)` eklendi ve ilk satırda `await this.assertSuperAdmin(actorUserId)`
  çağırıyor.
- `premium.controller.ts`: `GET admin/premium/settings` artık `@UseGuards(SessionGuard)` +
  `@CurrentAuth()` alıyor ve `settingsForAdmin(auth.user.id)` çağırıyor.

**Etki:** Süper admin olmayan platform rolleri (province/district admin) artık 403 alır; korunmasız
iç `settings()` çağrısı dışa kapalı.

### A2 — Governance admin uçları geo-scope uygulamıyor → düzeltildi

**Sorun:** `listPendingForAdmin`, `approve`, `reject` ve `adminAssign` çağrıları uygulama
kayıtlarına/atamalara `ViewerScope` uygulamıyordu; il/ilçe admini kendi kapsamı dışındaki
başvuruları listeleyip karara bağlayabiliyordu.

**Değişiklik (`governance.repository.ts`):**

- `listPendingForAdmin(params)` imzasına `scope: ViewerScope` eklendi ve sorguya
  `and ${this.applicationScopeWhere(params.scope)}` eklendi.
- Yeni `findApplicationForAdminByPublicId(publicId, scope)` eklendi (tekil erişim de kapsam filtreli).
- Yeni `applicationScopeWhere(scope)`: `super_admin` → `true`; `province_admin` → başvurunun ili
  **veya** bağlı grubun ili eşleşmeli; `district_admin` → ilçe **veya** grubun ilçesi eşleşmeli;
  diğer → `false`.

**Değişiklik (`governance.service.ts`):**

- `adminList` scope'u repository'ye geçiriyor.
- `approve`/`reject` hem ön okuma hem son okuma için `findApplicationForAdminByPublicId(publicId, scope)`
  kullanıyor → kapsam dışı `publicId` artık **404** döner (varlık sızdırmaz).
- `adminAssign` hedef kapsamı (`scopeTarget`) hesaplayıp yeni `assertAssignmentWithinScope(scope, target)`
  ile doğruluyor: `province_admin` il eşleşmesi, `district_admin` il+ilçe eşleşmesi ister; uyuşmazlıkta
  `COMMUNITY_SCOPE_MISMATCH` (403), platform rolü yoksa `COMMUNITY_ADMIN_REQUIRED` (403).

**Etki:** Kapsam dışı okuma/yazma kapandı. Mevcut `super_admin` davranışı değişmedi.

### A3 — Denetim kaydı kapsamsız → şema değişikliği ile tam çözüldü

**Sorun (iki parça):**

1. `moderation.service.ts` `auditEvents` ucu `admin_audit_events` ile `finance_admin_audit_events`
   tablolarını `union all` ile birleştiriyor ve **tüm** platform adminlerine finans denetim
   kayıtlarını gösteriyordu.
2. `admin_audit_events` tablosunda il/ilçe kolonu **yoktu**; bu yüzden genel denetim kaydı coğrafi
   olarak filtrelenemiyor, bir ilçe admini tüm Türkiye'nin yönetim işlemlerini görebiliyordu.

**Çözüm — 1. parça (finans kolu):**
`const includeFinanceAudit = scope.platformRole === 'super_admin';` eklendi; union'ın finans kolu
`where ${includeFinanceAudit}` ile kapılandı.

**Çözüm — 2. parça (coğrafi kapsam, şema değişikliği):**

- **Migration `packages/database/drizzle/0064_admin_audit_geo_scope.sql`** (yeni, ileri-yönlü):
  `admin_audit_events` tablosuna `province_id` / `district_id` (nullable, `ON DELETE RESTRICT`)
  kolonları ve `admin_audit_events_scope_idx (province_id, district_id, created_at, public_id)`
  indeksi eklendi. `meta/_journal.json`'a `idx: 63` girdisi işlendi.
- **`packages/database/src/schema.ts`**: tablo `adminAuditEvents` olarak (kısıt ve indeksleriyle)
  şemaya eklendi — daha önce hiç tanımlı değildi.
- **`apps/api/src/common/audit-scope.ts`** (yeni): `auditScopeColumns(sql, actorUserId)` yardımcısı,
  insert anında aktörün **aktif** `platform_role_assignments` kaydından il/ilçeyi materyalize eder
  (`platform_roles_user_active_idx` indeksini kullanır). Değer insert anında yazıldığı için aktörün
  rolü sonradan değişse bile geçmiş kayıtların kapsamı kaymaz.
- **Yazıcı uçlar (18 insert noktası):** `admin_audit_events`'e yazan tüm production noktalarına
  `province_id, district_id` kolonları ve `auditScopeColumns(...)` değeri eklendi —
  `ads/manual-ads.service.ts` (2), `support/support.service.ts` (2),
  `system-messages/system-messages.service.ts` (1), `premium/premium.service.ts` (2),
  `moderation/moderation.service.ts` (`auditInTx`), `moderation/admin-users.service.ts` (1),
  `governance/governance.repository.ts` (1), `groups/groups.repository.ts` (2),
  `posts/posts.repository.ts` (2), `event-hosting/event-hosting.service.ts` (1),
  `event-hosting/official-host-finalization.ts` (1), `survey/survey.service.ts` (3),
  `badges/badges.service.ts` (2), `events/events.repository.ts` (4).
- **Okuma filtresi:** `moderation.service.ts` içine `auditScopeWhere(scope)` eklendi ve
  `admin_audit_events` koluna uygulandı:
  - `super_admin` → tüm kayıtlar,
  - `province_admin` → `province_id = adminProvinceId`,
  - `district_admin` → `province_id = adminProvinceId AND (district_id IS NULL OR district_id = adminDistrictId)`,
  - diğer roller → hiç kayıt.

**Fail-closed davranış (bilinçli):** İki kolonu da `NULL` olan kayıtlar — süper admin işlemleri ve
migration öncesi geçmiş — yalnızca süper adminlere görünür. İl/ilçe adminleri bu kayıtları görmez.
Bu, veri sızıntısı yerine görünürlük kaybını seçen güvenli yöndür.

**Uygulama durumu:** `0064` migration'ı canlı veritabanına **uygulandı** (`pnpm db:migrate`;
`\d admin_audit_events` ile kolon, indeks ve FK'lar doğrulandı). Tablo uygulama anında **0 satır**
içeriyordu, yani bu ortamda geriye dönük kapsamsız kayıt sorunu oluşmadı.

---

## 2. Mantık / İş Kuralı (B)

### B1 — 30 günlük konum değişimi kuralı → uygulandı (onay yolunda)

**Sorun:** Kural yalnızca okuma yanıtlarında (`toUserLocation`) hesaplanıyordu; kuralı uygulayan
hiçbir yazma yolu yoktu. `LOCATION_CHANGE_WAIT_REQUIRED` sözleşmede tanımlıydı ama hiç fırlatılmıyordu.

**Kuralın yeri — ilk denemenin düzeltilmesi.** İlk turda kontrol `requestLocationChange`
(`PATCH /profile/location`) içine kondu. Bu, **mevcut davranışı bozdu**: baseline'dan gelen
`locations.integration.test.ts` testleri (`:152`, `:174`) `PATCH`'in bekleme süresinden bağımsız
olarak her zaman `200 pending` dönmesini bekliyor. Bu sistemde `PATCH` bir _değiştirme_ ucu değil,
bir _talep açma_ ucu; aktif konumu değiştiren tek yol `approveLocationChangeRequest`'tir.

`docs/09_PHASE_05_HANDOFF.md` §4 PATCH'in reddetmesini söylerken aynı bölümde "eski aktif kayıt
pasife çekilir, yeni aktif kayıt oluşturulur" diyerek **doğrudan değişim** akışını tarif ediyor;
uygulanmış olan "incelemeye kuyrukla" akışıyla uyuşmuyor. Doküman ile kod bu noktada baştan
ayrışmış. `rapor.md`'deki istismar senaryosunun zararı da onayda oluşuyor: _"PATCH → yeni talep;
admin onayı → 30 gün dolmadan değişim."_

Bu nedenle kural, değişimin fiilen gerçekleştiği **onay** adımına taşındı.

**Değişiklik (`locations.service.ts` `approveLocationChangeRequest`, `current` yüklendikten sonra):**

```ts
const nextChangeAt = nextLocationChangeAt(current.changedAt);
const remainingWaitMs = nextChangeAt.getTime() - Date.now();
if (remainingWaitMs > 0) {
  throw locationError('LOCATION_CHANGE_WAIT_REQUIRED', HttpStatus.CONFLICT, '...', {
    remainingWaitSeconds: Math.ceil(remainingWaitMs / 1000),
    nextLocationChangeAt: nextChangeAt.toISOString(),
    waitDays: Math.ceil(remainingWaitMs / (24 * 60 * 60 * 1000)),
  });
}
```

Hata kodu ve `details` alanları `docs/09_PHASE_05_HANDOFF.md:44-45` ile uyumludur.

**Doğrulama (sistem bozulmadı):**

- Mevcut 5 konum testi **değiştirilmeden** geçer; `PATCH` davranışı korunur.
- Onay yolu daha önce hiç test edilmiyordu; iki yeni test eklendi:
  `blocks approval while the 30-day wait has not elapsed` (→ 409 `LOCATION_CHANGE_WAIT_REQUIRED`,
  aktif konum ve `pending` durum korunur) ve `allows approval once the 30-day wait has elapsed`
  (→ 201 `approved`, yeni konum aktif, tek aktif kayıt).
- `user_locations.changed_at` şemada `NOT NULL DEFAULT now()` → `nextLocationChangeAt` hiçbir zaman
  geçersiz tarih almaz.
- Onboarding **etkilenmez**: ilk konum seçimi `POST /profile/location` → `selectInitialLocation`
  yolundan gider; bu yolda bekleme kontrolü yoktur.

### B2 — Takvim "hafta" aralığı timezone → düzeltildi

**Sorun:** `istanbulDayStart` `Intl` çıktısını doğrudan ISO dizesine gömüyordu ve
`istanbulWeekStart` haftanın gününü **kaydırılmış** (UTC'de bir gün geriye düşen) tarihten
hesaplıyordu → hafta başlangıcı bir gün kayıyordu.

**Değişiklik (`events.service.ts`):**

- `istanbulDateParts(date)` ayrıştırıldı: `{year, month, day}` döndürür.
- `istanbulDayStart` parçalardan sıfır dolgulu ISO dizesi kurar (off-by-one yok).
- `istanbulWeekStart` haftanın gününü **İstanbul takvim gününden**
  (`new Date(Date.UTC(year, month-1, day)).getUTCDay()`) hesaplar; gerekçe kodda yorumla belgelendi.

### B3 — `district_admin` il-geneli kampanya → düzeltildi

**Sorun:** `pending` listesindeki `district_admin` koşulu
`coalesce(pc.district_id, ${scope.adminDistrictId}) = ${scope.adminDistrictId}` idi; ilçesi `NULL`
olan (il geneli) kampanyaları **görünür** kılıyor, ancak `requireReviewable` tarafındaki
`canAdminModerateOrganization` bunları onaylanamaz sayıyordu → admin listede görüp "yetkiniz yok"
alıyordu.

**Değişiklik:** koşul `and pc.district_id = ${scope.adminDistrictId}` olarak sadeleştirildi; böylece
liste ile karar yetkisi aynı politikayı kullanır.

---

## 3. Worker (C)

### C1 — Kuyruğa hiçbir producer job eklemiyor → producer eklendi

**Sorun:** `new Worker('sosyospark-auctions', ...)` `auction.close_due` ve
`auction.payment_deadline_due` işlerini dinliyordu ama repo genelinde bu kuyruğa `add()` yapan
producer yoktu (doğrulandı: `grep -rn "sosyospark-auctions"` yalnızca aynı dosya kopyalarını
buluyor). BullMQ yolu (retry/backoff/gözlemlenebilirlik) ölü koddu.

**Değişiklik (`apps/worker/src/main.ts`):**

- `import { Queue, Worker } from 'bullmq';`
- Worker'ın **bloklayan** bağlantısından ayrı bir `queueConnection = createRedisConnection(env)`
  oluşturuldu (kendi `error`/`end` handler'ları ile).
- `const auctionQueue = new Queue('sosyospark-auctions', { connection: queueConnection });`
- 60 sn'lik interval artık `closeDueAuctions`/`defaultDuePayments`'ı doğrudan çağırmak yerine
  kuyruğa `auction.close_due` ve `auction.payment_deadline_due` işlerini bırakıyor
  (`removeOnComplete`/`removeOnFail` ile temizlenir); `dispatchEventReminders` doğrudan çağrılmaya
  devam ediyor (o bir kuyruk işi değil).
- Redis bağlantı hatası yolunda `queueConnection.disconnect()`, shutdown'da
  `await auctionQueue.close()` + `queueConnection.disconnect()`.

**Neden silmek yerine producer eklendi:** `docs/02_SYSTEM_ARCHITECTURE.md:201` ve
`docs/05_ARCHITECTURE_DECISIONS.md` (ADR-011) BullMQ'yu mimari gereklilik olarak tanımlıyor;
worker'ı kaldırmak dokümante edilmiş mimariyle çelişirdi.

**Kalan sınır:** Zamanlayıcı hâlâ `setInterval`; kaçırılan bir tick için BullMQ _repeatable job_
kullanılmıyor. Kuyruk artık gerçekten işliyor ama "kaçırılan iş" garantisi ayrı bir iştir
(bkz. Bölüm 6.7).

### C2 — Worker `defaultDuePayments` API sürümünden sapıyor → düzeltildi

**Sorun:** Üretimde ödeme default'unu worker tetiklediği için, API'nin `markPaymentDefault`
(`apps/api/src/auctions/auctions.service.ts:689-727`) yaptığı iki ek yazım atlanıyordu:
seçilmemiş tekliflerin `not_selected` kalması → admin `select-winner` çağrısında
"Offer is not selectable"; provisional winner'ın `payment_pending`'de asılı kalması.

**Değişiklik (`apps/worker/src/main.ts` `defaultDuePayments`, aynı transaction içinde):**

```ts
await tx`
  update auction_bids set status = 'submitted', updated_at = now()
  where auction_id = ${row.auction_id} and status = 'not_selected'
`;
await tx`
  update event_host_provisional_winners
  set state = 'cancelled', payment_state = 'failed', cancelled_at = now(), updated_at = now()
  where hosting_round_id = ${row.auction_id}
    and source_bid_id = ${row.bid_id}
    and state = 'payment_pending'
`;
```

İki blok da API sürümüyle birebir karşılaştırılarak eklendi.

---

## 4. Web (D)

### D1 — Locale rota tablosunda kırık yollar → düzeltildi

`apps/web/src/features/auth/routes.ts` içinde 4 yol gerçek dizinlerle uyuşmuyordu. Düzeltilen
değerler ve **dosya sisteminde doğrulanmış** karşılıkları:

| Anahtar                     | Eski | Yeni                                      | Dizin         |
| --------------------------- | ---- | ----------------------------------------- | ------------- |
| `tr.walletBankTransfer`     | —    | `/cuzdan/banka-transferi`                 | ✅ var        |
| `tr.myBids`                 | —    | `/tekliflerim`                            | ✅ var        |
| `tr.organizationRedeem`     | —    | `/kuruluslarim/:publicId/kampanyalar/kod` | ✅ var        |
| `en.followingOrganizations` | —    | `/en/following`                           | ✅ var        |
| `en.emailVerification`      | —    | `/en/verify-email`                        | ✅ yeni sayfa |
| `de.emailVerification`      | —    | `/de/email-bestaetigen`                   | ✅ yeni sayfa |

> Not: `rapor.md` yazılırken `/tekliflerim` dizininin varlığı yanlış değerlendirilmişti; düzeltme
> öncesi dizin listesiyle teyit edildi ve `operator-links.tsx` **değiştirilmedi** (zaten doğruydu).

### D2 — EN event-hosting etiketleri boş → dolduruldu

`event-hosting-pages.tsx` içinde `statusLabel`, `paymentLabel` ve `adminPaymentLabel` haritalarının
`en` sözlükleri boştu (`en: {}`), bu yüzden EN arayüzde durumlar `payment_pending` gibi ham
snake_case olarak görünüyordu.

**Değişiklik:** `statusLabel.en` (14 anahtar), `paymentLabel.en` (5 anahtar) dolduruldu;
`adminPaymentLabel` için hem `en` hem `de` haritalarına eksik `not_required` anahtarı eklendi.
Repo genelinde kalan boş locale haritası taraması temiz: `grep "en: {}\|de: {}"` → sonuç yok.

### D3 — `AdminShell` süper-admin kapısı nav ile tutarsız → tek kaynağa bağlandı

**Sorun:** `admin-shell.tsx` yalnızca `systemMessages` ve `ads` için süper admin kontrolü yapıyordu;
oysa `admin-nav.tsx` içinde 6 anahtar `superAdminOnly` (hosting, ads, finance, financeEft,
financeProviders, systemMessages). Süper admin olmayan bir platform admini menüde görmediği
`/yonetim/ev-sahipligi`, `/yonetim/finans*` sayfalarına doğrudan URL ile erişebiliyordu.

**Değişiklik (`admin-nav.tsx`):**

```ts
const SUPER_ADMIN_ONLY_NAV_KEYS = new Set<AdminNavKey>(
  ADMIN_NAV_GROUPS.flatMap((g) => g.items.filter((i) => i.superAdminOnly).map((i) => i.key)),
);
export function isSuperAdminOnlyNavKey(key: AdminNavKey): boolean { ... }
```

**Değişiklik (`admin-shell.tsx`):**

```ts
if (isSuperAdminOnlyNavKey(active) && user.platformRole !== 'super_admin') redirect(homeHref);
```

Nav tanımı artık **tek doğruluk kaynağı**; menüye eklenen yeni bir `superAdminOnly` sayfa otomatik
olarak kapılanır. Sayfaların `active` anahtarları tarandı ve hepsi nav anahtarlarıyla eşleşiyor
(`/de/admin/contact` ve `/yonetim/iletisim` dahil → `active="systemMessages"`).

### D4 — Geçersiz locale soft-404 → 404 durumu verildi

**Sorun:** Desteklenmeyen 2 harfli önek (`/xx/...`) `/not-found-locale`'e **rewrite** ediliyor,
dolayısıyla HTTP **200** dönüyordu (soft 404) — SEO ve izleme açısından yanıltıcı.

**Değişiklik (`middleware.ts`):** `NextResponse.rewrite(url, { status: 404 })`. Sayfa gövdesi
(TR bilgilendirme ekranı) korunur, durum kodu doğru olur. `/tr/...` → öneksiz yönlendirme ve
`en`/`de` geçişi değişmedi.

### D5 — EN/DE e-posta doğrulama TR sayfasına gidiyor → tam düzeltildi

**Aşama 1 — sayfalar (önceden yapılmıştı):**

- `locale/messages.ts`: `Messages` arayüzüne ve tr/en/de sözlüklerine `emailVerification` bloğu
  (11 anahtar) eklendi.
- `auth/email-verification-panel.tsx`: `locale` ve `messages` prop'ları alacak şekilde
  parametrelendi; gömülü Türkçe metinler ve sabit `authPath('tr', ...)` çağrıları kaldırıldı.
- `app/eposta-dogrula/page.tsx` yeni prop'larla güncellendi.
- **Yeni:** `app/en/verify-email/page.tsx` ve `app/de/email-bestaetigen/page.tsx` eklendi
  (build manifest'inde doğrulandı: `/en/verify-email/page`, `/de/email-bestaetigen/page`).

**Aşama 2 — bağlantıyı dile duyarlı üretmek (kullanıcı kararı: "Register DTO'ya opsiyonel
`locale` alanı ekle"):**

- `packages/contracts/src/auth.ts`: `registerLocaleSchema = z.enum(['tr','en','de'])` ve
  `RegisterLocale` tipi eklendi. `locale: registerLocaleSchema.optional()` alanı
  `registerRequestSchema` ve `resendEmailVerificationRequestSchema`'ya eklendi.
  Alan **opsiyonel** olduğu için `locale` göndermeyen eski istemciler bozulmaz (varsayılan `tr`).
- `packages/contracts/src/index.ts`: `registerLocaleSchema` ve `RegisterLocale` dışa aktarıldı.
- `apps/api/src/auth/verification-path.ts` (yeni): `emailVerificationPath(locale?)` →
  `tr: /eposta-dogrula`, `en: /en/verify-email`, `de: /de/email-bestaetigen`.
  API, web'in rota tablosunu içe aktaramadığı için eşleme burada tutulur; `Record<RegisterLocale, string>`
  olduğundan TypeScript yeni bir dil eklendiğinde eksik eşlemeyi derleme hatası yapar.
- `apps/api/src/auth/auth.service.ts`: iki doğrulama bağlantısı üretim noktası da
  `emailVerificationPath(input.locale)` kullanacak şekilde güncellendi — `register` (satır ~186) ve
  `resendEmailVerification` (satır ~705).
- Web: `register-form.tsx` kayıt gövdesine `locale` eklendi; `email-verification-panel.tsx`
  yeniden-gönderim çağrısına `locale` eklendi.

**Kapsam notu:** `registerBusinessRequestSchema` / `registerInstitutionRequestSchema`'ya `locale`
**eklenmedi** — işletme/kurum kaydı yolu e-posta doğrulaması üretmiyor
(`registerOperatorAccount` doğrudan oturum döner; `emailVerificationTokens` yazılmaz). Kullanılmayan
bir alan eklemek ölü API yüzeyi olurdu.

**Testler:** `packages/contracts/src/auth.test.ts` — locale opsiyonelliği ve bilinmeyen dil reddi;
`apps/api/src/auth/verification-path.test.ts` (yeni) — üç dil eşlemesi + varsayılan;
`apps/web/src/features/auth/register-form.test.tsx` — gövdede `locale: 'en'` doğrulaması.

### D6 — Kullanılmayan koruma yardımcıları → kaldırıldı

**Sorun:** `routes.ts` içindeki `isProtectedPath`/`isAuthPublicPath` yalnızca `routes.test.ts`'ten
referanslıydı; "merkezî rota koruması var" izlenimi veriyordu ama gerçek koruma sayfa-başı
guard'lara bağlıydı.

**Değişiklik:** İki yardımcı, onlara ait `PUBLIC_KEYS`/`PROTECTED_KEYS` listeleri ve karşılık gelen
test bloğu kaldırıldı (`routes.ts` −117/+2, `routes.test.ts` −26).

**Neden middleware'e bağlanmadı:** Middleware edge runtime'da oturumu doğrulayamaz; yalnızca çerez
varlığına bakan bir yönlendirme, çerez adı ortama göre değiştiği için (`__Host-` öneki)
production'da tüm korumalı sayfaları login'e yollama riski taşır. Bu nedenle ölü kod kaldırıldı,
davranış değiştirilmedi.

---

## 5. Yapılandırma / Şema (E)

### E1 — `FINANCE_ENCRYPTION_KEY` production'da zorunlu değil → zorunlu kılındı

**Sorun:** Alan varsayılan olarak kamuya açık geliştirme anahtarına düşüyordu ve production için
zorunlu kılınmıyordu → sağlayıcı sırları (PayTR/Shopier) bilinen bir anahtarla şifrelenebilirdi.

**Değişiklik (`packages/config/src/schemas.ts`):**

- Sabit `FINANCE_ENCRYPTION_KEY_DEVELOPMENT_DEFAULT` olarak tanımlandı ve varsayılan ondan okunuyor.
- `superRefine` içine: `NODE_ENV === 'production' && FINANCE_ENCRYPTION_KEY === <dev default>` →
  Zod issue → **fail-fast**.
- `.env.example`: Finance bölümü eklendi (`FINANCE_ENCRYPTION_KEY=change-me-...` + "production'da
  zorunludur" notu).

**Davranış etkisi (dikkat):** Production modunda anahtar tanımlı değilse API artık **başlamaz**.
Bu istenen fail-fast davranışıdır; operasyonel sonucu Bölüm 6.1'de.

### E2 — İyzico dışı webhook doğrudan-satın-alma amaçlarını "ödedi" sayıyor → fail-closed

**Sorun:** `POST /wallet/payment-intents` ile `premium_purchase` / `participation_purchase` /
`ad_purchase` amaçlı niyet oluşturulabiliyor ve ilgili sağlayıcının webhook'u bu niyeti "ödendi"
olarak işleyebiliyordu — yani iyzico dışı sağlayıcı üzerinden doğrudan satın alma yolu açıktı.

**Değişiklik (`finance.service.ts`):**

- Yeni `isDirectPurchasePurpose(purpose)` yardımcısı.
- `createPaymentIntent`: cüzdan yükleme kontrolünden sonra bu amaçlar
  `DIRECT_PURCHASE_ENDPOINT_REQUIRED` (400) ile reddedilir.
- `handleWebhook`: aynı amaçlar `DIRECT_PURCHASE_ENDPOINT_REQUIRED` (409) ile reddedilir.

**Geriye dönük uyumluluk:** Web uygulamasının doğrudan satın alma akışı `POST /purchases`
(iyzico) kullanıyor — `POST /wallet/payment-intents` **değil** — bu yüzden web kırılmaz
(kod ile doğrulandı). Harici/üçüncü taraf bir istemci bu uçları doğrudan-satın-alma amaçlarıyla
kullanıyorsa artık 400 alır (bkz. Bölüm 6.6).

### E3 — `revoked_at` filtresi tutarsızlığı + şema drifti → tam düzeltildi

**Değişiklik 1 — filtre tutarsızlığı:** İki "active-only" sorguya
`isNull(platformRoleAssignments.revokedAt)` eklendi:

- `apps/api/src/auth/session.service.ts` (oturum platform rolü sorgusu)
- `apps/api/src/locations/locations.repository.ts` (`findActivePlatformRole`)

Diğer beş sorguyla (`require-super-admin.ts`, `admin-users.service.ts`, `ads.service.ts`,
`premium.service.ts`, `finance.service.ts`) artık tutarlı.

**Değişiklik 2 — şema drifti (önceki raporda "açık" bırakılmıştı, artık kapandı):**
`packages/database/src/schema.ts` içindeki `platformRoleAssignments` tanımına
`platform_roles_revoked_active_chk` CHECK kısıtı eklendi:

```ts
check(
  'platform_roles_revoked_active_chk',
  sql`(${table.active} = true AND ${table.revokedAt} IS NULL) OR (${table.active} = false)`,
),
```

**Önceki gerekçe düzeltmesi:** Bir önceki raporda "`drizzle-kit generate` ikinci bir
`ADD CONSTRAINT` üretir" diye yazılmıştı. Bu **yanlıştı**. Doğrulama: kısıt zaten
`packages/database/drizzle/0005_phase_09_groups.sql:31`'de tanımlı ve canlı veritabanında mevcut
(`\d platform_role_assignments` ile doğrulandı). Ayrıca `drizzle/meta/` dizininde yalnızca
`0000`–`0004` snapshot'ları var; 63 migration'ın geri kalanı elle yazılmış ve `drizzle-kit generate`
fiilen **kullanılmıyor**. Dolayısıyla `schema.ts`'i gerçek şemayla hizalamak yan etki üretmez —
bu tam olarak drift'i kapatan değişikliktir.

**Açık kalan (ayrı eksik, bu bulgunun kapsamı dışında):** `platform_role_assignments.revoked_at`
alanını set eden bir yazar (rol iptal yolu) hâlâ yok. Kısıt bunu engellemez; ayrı bir iş kalemidir.

### E4 — `MemberAccountGuard` auth yokken "member" varsayıyor → fail-closed

**Eski:** `const kind = request.auth?.user.accountKind ?? 'member';` → `request.auth` yoksa guard
**geçiriyordu**.

**Yeni:** `request.auth` yoksa `UNAUTHORIZED` (401); `accountKind !== 'member'` ise
`ACCOUNT_KIND_FORBIDDEN` (403). Latent savunma-derinliği boşluğu kapandı; `SessionGuard` varken
davranış aynı.

### E5 — `readSessionToken` alternatif çereze düşüyor → düşme kaldırıldı

**Eski:** Birincil çerez yoksa her durumda `sessionCookieName(!secure)` adına düşülüyordu; yani
`secure=true` iken bile `__Host-` öneki olmayan ada bakılıyordu.

**Yeni:** `secure` ise `undefined` döner; alternatif ada yalnızca geliştirmede (Secure kapalıyken)
düşülür. `clearSessionCookie`'nin iki adı da temizlemesi (tutarlılık) korundu.

### E6 — Kullanıcıya görünen "TODO:" metinleri → kaldırıldı

**Değişiklik:**

- `features/legal/purchase-summary.tsx`: `pending()` artık `TODO: ...` yerine
  "«alan» ödeme sırasında doğrulanarak doldurulacak." döner; geçersiz tutar için
  "Geçerli işlem tutarı ödeme sırasında belirlenecek."
- `app/mesafeli-satis-sozlesmesi/page.tsx`: kullanıcıya görünen `TODO:` öneki kaldırıldı, cümle
  korundu.

**Yapılmayan:** Hukuki metnin kendisi **yazılmadı** (uydurma yasak ve doğru olmaz). Sayfa hâlâ
`LegalDraftNotice` ile "taslak" olarak işaretli; hukuki içeriğin tamamlanması Bölüm 6.5'te.

---

## 6. Kalan İşler ve Sınırlar

### 6.1 — E1 operasyonel adımı (kullanıcı kararı: kod düzeltmesi kalsın, `.env`'e dokunulmadı)

**Kritik:** Sunucudaki `.env.local` içinde `NODE_ENV=production` ayarlı ve
`FINANCE_ENCRYPTION_KEY` **tanımlı değil**. Ayrıca veritabanında şifreli sağlayıcı kimlik bilgileri
**mevcut** (salt-okunur sorgu: `paytr` 209 bayt, `shopier` 109 bayt; `iyzico` boş — iyzico kimlik
bilgileri zaten yalnızca ortam değişkeninden okunuyor).

Sonuç: bu düzeltmeyle birlikte production modunda yeni bir başlatma, anahtar tanımlı değilse
**fail-fast** ile durur. Devreye alma sırasında operatör iki yoldan birini seçmeli:

1. **Mevcut kimlik bilgilerini koru:** `FINANCE_ENCRYPTION_KEY` değerini bugüne kadar kullanılan
   geliştirme varsayılanı (`development-finance-envelope-key-change-me`) olarak tanımla. Şifreli
   PayTR/Shopier kayıtları okunabilir kalır; **ancak güvenlik kazancı yoktur.**
2. **Gerçekten güçlü anahtar kullan:** Yeni rastgele bir anahtar tanımla ve PayTR/Shopier kimlik
   bilgilerini yönetim panelinden **yeniden gir** (eski şifreli blob'lar bu anahtarla çözülemez;
   anahtar türetimi `sha256(FINANCE_ENCRYPTION_KEY)` olduğu için sürüm/rotasyon mekanizması yoktur).

Şu an çalışan API/worker süreçleri eski derlemeyi kullandığı ve deploy yapılmadığı için **etkilenmedi**.

### 6.2 — E3 şema drifti → kapandı

`schema.ts` ↔ `0005_phase_09_groups.sql` CHECK kısıtı farkı giderildi (bkz. E3, Değişiklik 2).
Kalan tek parça: `platform_role_assignments.revoked_at`'i set eden bir yazar yok (rol iptal yolu
bulunmuyor) — bu, E3'ten bağımsız ayrı bir eksik olarak duruyor.

### 6.3 — A3 tam geo-scope → kapandı

`admin_audit_events`'e `province_id`/`district_id` eklendi, migration `0064` canlıya uygulandı,
yazıcı ve okuyucu taraflar kapsamlandı (bkz. A3).

### 6.4 — D5 e-posta bağlantısı → kapandı

Doğrulama bağlantısı artık kayıt sırasında seçilen arayüz diline göre üretiliyor
(`/eposta-dogrula`, `/en/verify-email`, `/de/email-bestaetigen`); bkz. D5.
Kalan tek parça: e-posta **şablonu** (konu/gövde metni) hâlâ tek dilli; bu bulgunun kapsamında
değildi ve değiştirilmedi.

### 6.5 — E6 hukuki metin

Yer tutucu görünümü düzeltildi; mesafeli satış sözleşmesinin hukuki içeriği (yürürlük tarihi, metin
sürümü, ön bilgilendirme, onay kaydının saklanması) hâlâ tamamlanmalıdır. Bu bir hukuk işidir.

### 6.6 — E2 geriye dönük uyumluluk

`POST /wallet/payment-intents` artık doğrudan-satın-alma amaçlarını reddediyor. Web uygulaması
etkilenmiyor (doğrulandı), ancak bu uçları bu amaçlarla kullanan harici bir istemci/entegrasyon
varsa 400 alacaktır.

### 6.7 — C1 zamanlayıcı

Producer eklendi ve kuyruk artık gerçekten işliyor; ancak tetikleme hâlâ `setInterval`. BullMQ
_repeatable job_'a geçilmediği için "kaçırılan tick" telafisi yoktur.

### 6.8 — Kapsam dışı / dokunulmayanlar

- `rapor.md` Bölüm 7'deki yanlış pozitifler (kasıtlı olarak değiştirilmedi).
- Önceden var olan **10 ESLint uyarısı** (kullanılmayan `eslint-disable` yönergeleri;
  `campaigns-pages.tsx`, `group-manage-page.tsx`, `groups-pages.tsx`, `business-pages.tsx`,
  `profile-badges.tsx`) — bu düzeltmelerle ilgisiz, dokunulmadı (0 hata).
- Repo'da önceden bulunan `*.orig` yedek dosyaları (9 adet) — bu çalışmada oluşturulmadı,
  silinmedi.

---

## 7. Doğrulama

Sunucu kaynakları her işlem öncesi kontrol edildi (RAM ~4,8 GiB kullanılabilir, disk 7,4–7,9 GB
boş) ve tüm komutlar `NODE_OPTIONS=--max-old-space-size=2048..3072` + `--concurrency=1..2`
ile çalıştırıldı. **Deploy alınmadı.**

| Adım           | Komut                                                             | Sonuç                                                                               |
| -------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Tip kontrolü   | `pnpm turbo run typecheck lint test:unit --concurrency=1`         | ✅ **28/28 görev başarılı**                                                         |
| Lint           | (aynı komut)                                                      | ✅ 0 hata (10 önceden var olan `no-img-element` uyarısı)                            |
| Birim testleri | (aynı komut)                                                      | ✅ **690 test geçti** (api 244, web 292, contracts 136, config 8, database 6, ui 4) |
| Build (tümü)   | `pnpm turbo run build --concurrency=1`                            | ✅ **8/8 başarılı** (api, worker, web, contracts, config, database, ui, test-utils) |
| Build çıktısı  | `.next/server/app/{en/verify-email,de/email-bestaetigen}/page.js` | ✅ iki yeni rota da üretildi                                                        |
| Migration      | `pnpm db:migrate` + `\d admin_audit_events`                       | ✅ `province_id`, `district_id`, `admin_audit_events_scope_idx`, iki FK doğrulandı  |
| Biçimlendirme  | `pnpm exec prettier --check <değişen dosyalar>`                   | ✅ temiz                                                                            |

**A3/D5 sonrası ek doğrulama (bu turda):** `NODE_OPTIONS=--max-old-space-size=2048..3072` +
`--concurrency=1` ile yukarıdaki tablonun tamamı yeniden çalıştırıldı; A3'ün 18 insert noktası ve
D5'in API/contract/web zinciri bu doğrulamaya dahildir. **Deploy alınmadı**; çalışan API/worker/web
süreçleri hâlâ eski derlemeyi kullanıyor.

### Düzeltmelerin gerektirdiği test güncellemeleri

| Dosya                                                | Neden                                                                                                                                                                |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/config/src/env.test.ts`                    | Production fixture'ına yeni zorunlu `FINANCE_ENCRYPTION_KEY` eklendi + "dev anahtarı production'da reddedilir" testi yazıldı (E1'in kendisi test edilir hâle geldi). |
| `apps/web/src/features/legal/legal-pages.test.tsx`   | `TODO:` metnine bağlı 4 doğrulama yeni kopyaya güncellendi; ham "TODO" göstermeme koruması `queryAllByText(/TODO/)` ile güçlendirildi (E6).                          |
| `apps/web/src/features/auth/routes.test.ts`          | Kaldırılan ölü yardımcıların test bloğu silindi (D6).                                                                                                                |
| `packages/contracts/src/auth.test.ts`                | `locale` alanının opsiyonel olduğu ve bilinmeyen dilin (`fr`) reddedildiği test edildi (D5).                                                                         |
| `apps/api/src/auth/verification-path.test.ts` (yeni) | Üç dilin doğru sayfaya eşlendiği ve dil verilmediğinde `tr`'ye düşüldüğü test edildi (D5).                                                                           |
| `apps/web/src/features/auth/register-form.test.tsx`  | Kayıt gövdesinde `locale: 'en'` gönderildiği doğrulandı (D5).                                                                                                        |

---

## 8. Değişen Dosyalar

İzlenen dosyalar: **48 dosya, +589 / −255**. Yeni (izlenmeyen) dosyalar: 8
(`apps/api/src/common/audit-scope.ts`, `apps/api/src/auth/verification-path.ts`,
`apps/api/src/auth/verification-path.test.ts`,
`packages/database/drizzle/0064_admin_audit_geo_scope.sql`,
`apps/web/src/app/en/verify-email/page.tsx`, `apps/web/src/app/de/email-bestaetigen/page.tsx`,
`rapor-fix.md`, `rapor.md`).

```
.env.example                                          +5   -0    (E1)
apps/api/src/ads/manual-ads.service.ts                +5   -4    (A3)
apps/api/src/auth/account-kind.guard.ts               +8   -2    (E4)
apps/api/src/auth/auth.service.ts                     +3   -2    (D5)
apps/api/src/auth/cookie.ts                           +7   -1    (E5)
apps/api/src/auth/session.service.ts                  +5   -1    (E3)
apps/api/src/badges/badges.service.ts                 +7   -4    (A3)
apps/api/src/campaigns/campaigns.service.ts           +1   -1    (B3)
apps/api/src/event-hosting/event-hosting.service.ts   +3   -2    (A3)
apps/api/src/event-hosting/official-host-finalization.ts +4 -2    (A3)
apps/api/src/events/events.repository.ts             +13   -8    (A3)
apps/api/src/events/events.service.ts                +15   -5    (B2)
apps/api/src/finance/finance.service.ts              +20   -0    (E2)
apps/api/src/governance/governance.repository.ts     +40   -2    (A2, A3)
apps/api/src/governance/governance.service.ts        +35   -4    (A2)
apps/api/src/groups/groups.repository.ts              +7   -4    (A3)
apps/api/src/locations/locations.repository.ts        +6   -2    (E3)
apps/api/src/locations/locations.service.ts          +15   -0    (B1)
apps/api/src/moderation/admin-users.service.ts        +3   -2    (A3)
apps/api/src/moderation/moderation.service.ts        +22   -2    (A3)
apps/api/src/posts/posts.repository.ts                +5   -4    (A3)
apps/api/src/premium/premium.controller.ts            +7   -2    (A1)
apps/api/src/premium/premium.service.ts              +13   -5    (A1, A3)
apps/api/src/support/support.service.ts               +5   -4    (A3)
apps/api/src/survey/survey.service.ts                 +8   -6    (A3)
apps/api/src/system-messages/system-messages.service.ts +4 -2    (A3)
apps/web/src/app/eposta-dogrula/page.tsx              +8   -3    (D5)
apps/web/src/app/mesafeli-satis-sozlesmesi/page.tsx   +2   -2    (E6)
apps/web/src/features/admin/admin-nav.tsx            +14   -0    (D3)
apps/web/src/features/admin/admin-shell.tsx           +9   -2    (D3)
apps/web/src/features/auth/email-verification-panel.tsx +23 -15  (D5)
apps/web/src/features/auth/register-form.test.tsx     +2   -0    (D5 testi)
apps/web/src/features/auth/register-form.tsx          +1   -0    (D5)
apps/web/src/features/auth/routes.test.ts             +0  -26    (D6)
apps/web/src/features/auth/routes.ts                  +6 -111    (D1, D6)
apps/web/src/features/event-hosting/event-hosting-pages.tsx +33 -4 (D2)
apps/web/src/features/legal/legal-pages.test.tsx     +13   -5    (E6 testi)
apps/web/src/features/legal/purchase-summary.tsx      +2   -2    (E6)
apps/web/src/features/locale/messages.ts             +53   -0    (D5)
apps/web/src/middleware.ts                            +3   -2    (D4)
apps/worker/src/main.ts                              +42  -11    (C1, C2)
packages/config/src/env.test.ts                      +21   -0    (E1 testi)
packages/config/src/schemas.ts                       +13   -1    (E1)
packages/contracts/src/auth.test.ts                  +17   -0    (D5 testi)
packages/contracts/src/auth.ts                       +10   -0    (D5)
packages/contracts/src/index.ts                       +2   -0    (D5)
packages/database/drizzle/meta/_journal.json          +7   -0    (A3)
packages/database/src/schema.ts                      +42   -0    (A3, E3)
```

---

## 9. Geri Alma

Hiçbir commit atılmadı; tüm değişiklikler `fix/rapor-bulgulari` dalında çalışan ağaçta durur.

```bash
# Tamamını geri al
git checkout -- .
git clean -fd \
  apps/web/src/app/en/verify-email apps/web/src/app/de/email-bestaetigen \
  apps/api/src/common/audit-scope.ts apps/api/src/auth/verification-path.ts \
  apps/api/src/auth/verification-path.test.ts \
  packages/database/drizzle/0064_admin_audit_geo_scope.sql

# Tek dosya
git checkout -- <path>
```

`rapor.md` ve `rapor-fix.md` izlenmeyen dosyalardır; geri alma komutlarından etkilenmez.

**Dikkat — migration geri alınamaz sayılır.** `0064_admin_audit_geo_scope.sql` canlı veritabanına
uygulandı ve `drizzle/__drizzle_migrations` tablosuna kaydedildi. Kod geri alınsa bile şema
kolonları kalır; bu **bilinçli** olarak geriye uyumludur (kolonlar nullable, okuyucu filtre kod
tarafında). AGENTS.md gereği migration reset yasaktır; geri alma gerekirse ileri-yönlü yeni bir
migration yazılmalıdır (ör. `DROP COLUMN province_id, district_id`).
