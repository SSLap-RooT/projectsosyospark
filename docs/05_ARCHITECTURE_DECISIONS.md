# SosyoSpark — Mimari Karar Kayıtları (ADR)

**Belge:** `05_ARCHITECTURE_DECISIONS.md`
**Biçim:** Her karar ADR
**Durum tarihi:** 2026-07-25

---

## ADR-001 — Modüler monolit

**Bağlam:** Ürün geniş domain’li (sosyal, etkinlik, ihale, finans) ancak ekip ve ilk teslim hızı sınırlı. Mikroservis operasyon maliyeti yüksek.

**Karar:** TypeScript modüler monolit; NestJS domain modülleri + ayrı worker process.

**Neden:** Net sınırlarla ileride ayrışma mümkün; tek deploy ile tutarlı transaction; finans için ACID kolay.

**Alternatifler:** (A) Next.js fullstack tek process (B) Gün 1 mikroservisler (C) Modüler monolit — seçildi.

**Olumlu:** Hız, tutarlılık, sade ops.
**Olumsuz:** Tek codebase büyüyebilir; disiplin gerekir.

**Yeniden değerlendirme:** Tek bir domain’in bağımsız ölçek/SLA ihtiyacı kanıtlanırsa (ör. medya veya ödeme) o modül ayrılır.

---

## ADR-002 — Monorepo yapısı

**Bağlam:** FE, BE, worker ve ortak sözleşmeler senkron değişmeli.

**Karar:** pnpm workspaces + Turborepo monorepo (`apps/*`, `packages/*`).

**Neden:** Paylaşılan Zod tipleri; atomik PR; referans tema ayrı klasörde kalır.

**Alternatifler:** Çoklu repo; tek paket kaos.

**Olumlu:** Sözleşme drift azalır.
**Olumsuz:** CI cache/tooling gerekir.

**Yeniden değerlendirme:** Ekip/repo erişim sınırları zorunlu olursa paket publish ile kısmi ayırım.

---

## ADR-003 — Frontend / backend ayrımı

**Bağlam:** PWA + SEO URL’leri + uzun işler + webhook’lar + cookie session.

**Karar:** `apps/web` Next.js App Router; `apps/api` NestJS; `apps/worker` BullMQ. Tarayıcı same-origin `/api/v1/*` ile konuşur; reverse proxy NestJS’e iletir (ayrı BFF yok).

**Neden:** Sorumluluk ayrımı; worker ölçekleme; host-only cookie güvenliği.

**Alternatifler:** Next Route Handlers’da tüm iş; cross-origin API.

**Olumlu:** Net sınır, test edilebilirlik.
**Olumsuz:** İki runtime + proxy.

**Yeniden değerlendirme:** Edge ihtiyaçları artarsa seçili read endpoint’ler edge’e alınabilir.

---

## ADR-004 — Tema adaptasyonu

**Bağlam:** SocialV 5.2.3 lisanslı; Bootstrap/jQuery/demo içerik taşıma riski.

**Karar:** Tema salt `reference-ui/`; görsel dil ve ekran düzeni referans; runtime (jQuery, Bootstrap JS, Zuck, SweetAlert2) taşınmaz; React tasarım sistemi yeniden kurulur.

**Neden:** Erişilebilirlik, PWA, sürdürülebilirlik, ürün markası.

**Alternatifler:** Statik HTML’i serve etmek; Bootstrap’i olduğu gibi sarmalamak.

**Olumlu:** Temiz mimari.
**Olumsuz:** Erken UI eforu.

**Yeniden değerlendirme:** Yok — ürün kuralı.

---

## ADR-005 — Kimlik doğrulama

**Bağlam:** E-posta/şifre birincil; Google/Apple sonra; güvenli oturum; Redis oturum kaybı riski kabul edilemez.

**Karar:** Argon2id; opaque session cookie; **authoritative session store = PostgreSQL** (yalnız token hash). Redis session SoT değildir. OAuth adapter hazır/kapalı. E-posta doğrulama zorunluluğu Aşama 21. Ayrıntılı same-origin/cookie: ADR-020.

**Neden:** Revoke, denetim ve Redis flush dayanıklılığı.

**Alternatifler:** Redis-only session; JWT localStorage.

**Olumlu:** Dayanıklı revoke.
**Olumsuz:** Her istekte DB lookup (opsiyonel Redis cache ile azaltılır).

**Yeniden değerlendirme:** Native app gelirse ek token modeli.

---

## ADR-006 — Platform rolleri vs kaynak atamaları

**Bağlam:** Tek hesap çoklu yetki; belediye/üniversite/işletme/grup yöneticiliği karışıklığı.

**Karar:** Ayrı modeller:
- Platform: `standard_user`, `super_admin`, `province_admin`, `district_admin`
- Org types: `business`, `municipality`, `university`, `institution`
- Org roles: `owner`, `admin`, `staff`
- Group roles: `owner`, `admin`, `moderator`, `member`

Belediye/üniversite kullanıcı platform rolü değildir. İşletme/grup yöneticiliği global enum değildir. Kontrol sırası: identity → sanction → platform → regional → org/group assignment → ownership → geo.

21 Ekim 2026 uygulama açıklaması: Kullanıcı talebiyle il/ilçe başvurularının süper
admin tarafından onaylanması, aynı transaction içinde ilgili kapsamda
`province_admin` / `district_admin` atamasını da oluşturur. Grup sözcülüğü bu
yetkiyi vermez. Başvuru ve doğrudan bölgesel atama yalnız süper admin tarafından
yetkilendirilir; kapsam, kendi kendini atama ve geçmiş onayların kontrollü geçiş
kuralları [bölgesel başvurular belgesinde](REGIONAL_APPLICATIONS_AND_MOBILE_UX.md) açıklanır.

**Neden:** Rol yükseltme ve kapsam sızıntısını önlemek.

**Alternatifler:** Tek birleşik role enum; FE-only hide.

**Olumlu:** Net sınırlar, test edilebilir.
**Olumsuz:** Assignment tabloları daha fazla.

**Yeniden değerlendirme:** OpenFGA gibi ReBAC ihtiyaç kanıtlanırsa.

---

## ADR-007 — Bölgesel veri izolasyonu

**Bağlam:** İl sınırları ürün değişmezi; geliştirici unutkanlığı sızıntı riski.

**Karar:** Zorunlu `ViewerScope` alan geo repository/policy; controller ham geo SQL yazmaz; FK+index; Aşama 05’ten negatif integration test; admin bypass auditli ayrı policy. RLS kararı Aşama 21’e ertelenmez — ADR-024 spike gate.

**Neden:** Manuel filtre yetersiz.

**Alternatifler:** Yalnız FE filter; yalnız RLS; yalnız app filter.

**Olumlu:** Merkezi enforcement.
**Olumsuz:** Repository disiplin maliyeti.

**Yeniden değerlendirme:** RLS spike sonucu (ADR-024).

---

## ADR-008 — Finansal ledger

**Bağlam:** Bakiye, bilet, ihale, reklam, premium, iade, hakediş.

**Karar:** Append-only çift taraflı ledger; kuruş `BIGINT`; wallet liability projection (doğrudan UPDATE yok); `business_payable` hakediş yükümlülüğü (çekilebilir cüzdan değil); organizer wallet yok; düzeltme yalnız reversal; Σdebit=Σcredit.

**Neden:** Muhasebe değişmezleri ve denetlenebilirlik.

**Alternatifler:** Tek balance kolonu; floating decimal; hakedişi business wallet’a yazmak.

**Olumlu:** Denetlenebilir.
**Olumsuz:** Daha fazla kod.

**Yeniden değerlendirme:** Yok — ürün değişmezi.

---

## ADR-009 — Ödeme provider adapter ve webhook

**Bağlam:** PayTR/Shopier; sahte ve tekrarlayan webhook.

**Karar:** Ortak adapter; uygulama idempotency `(actor_id, operation, key)` + request_hash; webhook unique `(provider, provider_event_id)`; invalid signature → 4xx + security log, finans yok; valid duplicate → 2xx, ikinci ledger yok. Secret yönetimi ADR-023.

**Neden:** Çift bakiye ve sahte ödeme engeli.

**Alternatifler:** Global unique idempotency key; imzasız webhook.

**Olumlu:** Güvenli yeniden deneme.
**Olumsuz:** Adapter + idempotency altyapısı.

**Yeniden değerlendirme:** Yeni TR sağlayıcı.

---

## ADR-010 — Object storage

**Bağlam:** Medya + gizli belgeler; sunucu kilitlememe.

**Karar:** S3 uyumlu (MinIO local; R2/S3 prod); presigned upload; public/private bucket ayrımı; CDN public medya.

**Neden:** Ölçek, güvenlik, maliyet.

**Alternatifler:** Lokal disk; DB bytea.

**Olumlu:** Ölçeklenir.
**Olumsuz:** Operasyonel bağımlılık.

**Yeniden değerlendirme:** Vendor lock maliyetinde multi-backend.

---

## ADR-011 — Queue / worker

**Bağlam:** Görsel/video, mail, bildirim, ihale timeout, ödeme settle.

**Karar:** Redis + BullMQ; `apps/worker` ayrı process.

**Neden:** API latency korunur; retry/backoff; zamanlanmış işler (24s ihale).

**Alternatifler:** Inline async; cron only; Kafka gün 1.

**Olumlu:** Basit ve yeterli.
**Olumsuz:** Redis tek nokta — HA gerekir.

**Yeniden değerlendirme:** Olay hacmi Kafka’yı zorunlu kılarsa.

---

## ADR-012 — Realtime

**Bağlam:** İlk sürüm uygulama içi bildirim; push sonra.

**Karar:** SSE + Redis pub/sub fanout; Web Push Aşama 20.

**Neden:** Bildirim için WS kompleksitesi gereksiz; PWA ile uyumlu.

**Alternatifler:** Socket.IO gün 1; yalnız polling.

**Olumlu:** Basit, HTTP dostu.
**Olumsuz:** İki yönlü etkileşim sınırlı.

**Yeniden değerlendirme:** Canlı sayaç/presence gerekirse WS eklenir.

---

## ADR-013 — PWA ve offline cache güvenliği

**Bağlam:** Mobil öncelik; kurulabilir; offline shell; private veri sızıntısı riski.

**Karar:**
- Manifest + Service Worker
- **Aşama 03:** SW yalnız app shell + güvenli statik dosyaları cache eder
- Oturum gerektiren API cevapları başlangıçta Cache Storage’a yazılmaz
- Feed, profil, bildirim, finans ortak cache’e alınmaz
- Önceden görüntülenen kullanıcı içeriklerinin offline desteği **Aşama 20**; cache namespace kullanıcı kimliğine bağlı
- Logout, hesap değişimi, yaptırım, session revoke → kullanıcı offline cache temizlenir
- Finans, özel belgeler, admin verileri, QR secret, ödeme cevapları **asla** offline cache’e alınmaz
- Eski SW sürümleri kontrollü temizlenir
- Offline create yok

**Neden:** Kurallar 63–67 + oturumlu veri sızıntısını önlemek.

**Alternatifler:** Tüm GET’leri cache’lemek; native-only.

**Olumlu:** Güvenli PWA kabuğu.
**Olumsuz:** Erken offline içerik sınırlı.

**Yeniden değerlendirme:** Aşama 20 user-scoped cache tasarımı.

---

## ADR-014 — Çoklu dil ve URL

**Bağlam:** TR/EN/DE; coğrafi URL korunmalı.

**Karar:** next-intl catalogs. Canonical URL:
- TR: `/antalya/muratpasa` (`/tr` zorunlu değil)
- EN: `/en/antalya/muratpasa`
- DE: `/de/antalya/muratpasa`

Locale cookie tercih saklar; canonical’ın yerini almaz. Kullanıcı içeriği çevrilmez.

**Neden:** SEO + ürün geo URL + i18n netliği.

**Alternatifler:** Zorunlu `/tr` prefix; yalnız cookie locale.

**Olumlu:** Paylaşılabilir URL’ler.
**Olumsuz:** Routing karmaşıklığı.

**Yeniden değerlendirme:** Yeni dil.

---

## ADR-015 — Test stratejisi

**Bağlam:** Aşamalı teslim; full E2E her PR’da pahalı.

**Karar:** Her aşamada unit + integration + hedefli browser; full E2E kilometre taşları 08/14/18/21.

**Neden:** Şartname kalite kapısı; hız/kalite dengesi.

**Alternatifler:** Her PR full E2E; testsiz hız.

**Olumlu:** Sürdürülebilir CI.
**Olumsuz:** Ara regresyon riski — kilometre taşları telafi.

**Yeniden değerlendirme:** Flaky oran yükselirse suite bölünür.

---

## ADR-024 — PostgreSQL RLS ve ViewerScope

**Bağlam:** SosyoSpark’ta normal kullanıcı başka il verisini ana akışta göremez. Coğrafi filtrelerin controller içine dağılması veri sızıntısı riski oluşturur. Aşama 05 önkoşulu olarak PostgreSQL Row-Level Security (RLS) ek savunma katmanı olarak değerlendirildi.

**Spike notları:** PostgreSQL RLS tablo bazında etkinleştirilir; policy yoksa default-deny uygulanır. Policy ifadeleri query sırasında satır bazında değerlendirilir. Superuser ve `BYPASSRLS` yetkili roller RLS’i bypass eder; tablo sahibi de `FORCE ROW LEVEL SECURITY` kullanılmadıkça normalde policy dışında kalabilir. Foreign key/unique gibi bütünlük kontrolleri RLS’i bypass eder. Bu davranışlar uygulama bağlantı rolü, migration rolü ve background job ayrımını netleştirmeden RLS’i tek güvenlik sınırı yapmayı riskli kılar.

**Karar:** Aşama 05’te RLS etkinleştirilmeyecek. Merkezi uygulama seviyesi `ViewerScope` + policy/repository katmanı zorunlu güvenlik sınırı olarak kullanılacak. RLS, Aşama 06-08’de geo-scoped içerik tabloları çoğaldıktan sonra, ayrı uygulama DB rolü ve `SET LOCAL app.viewer_*` tasarımıyla ek savunma katmanı olarak yeniden değerlendirilecek.

**Zorunlu kural:** RLS kullanılmasa da controller içinde ham `province_id` / `district_id` filtreleri dağıtılamaz. Geo-scoped repository/query işlemleri `ViewerScope` alır; admin bypass ayrı policy ve audit gerektirir.

**Neden:** Bu fazda gerçek risk controller/query dağılmasıdır. RLS’in yanlış rol/policy kurulumu sessiz veri gizleme veya beklenmeyen bypass üretebilir. Uygulama katmanındaki merkezi scope test edilebilir ve modüler monolit sınırına daha uygundur.

**Alternatifler:** (A) Yalnız RLS (reddedildi), (B) yalnız controller filtreleri (reddedildi), (C) merkezi ViewerScope, ileride RLS defense-in-depth (seçildi).

**Olumlu:** Kurallar TypeScript servis/repository katmanında görünür ve test edilebilir. Controller sınırı korunur.

**Olumsuz:** DB tek başına tüm geo sızıntılarını engellemez; yeni geo tabloları policy/repository dışında sorgulanırsa testlerle yakalanmalıdır.

**Yeniden değerlendirme:** Aşama 08 kilometre taşı öncesi posts/groups/events gibi geo-scoped tablolar eklendikten sonra RLS pilotu yapılır.

---

## ADR-016 — Deployment stratejisi

**Bağlam:** Local/staging/prod; güvenli migrate.

**Karar:** Containerized apps; Compose local (Postgres, Redis, MinIO, Mailpit); same-origin reverse proxy; staging≈prod; secret manager; CI lint/type/test/migration-drift; production migrate ayrı gözlemlenebilir adım (container-start migrate yok); PITR yedek.

**Neden:** Tekrarlanabilirlik; kontrolsüz şema riskini önlemek.

**Alternatifler:** Bare metal; start’ta auto-migrate.

**Olumlu:** Güvenli release.
**Olumsuz:** Release disiplini gerekir.

**Yeniden değerlendirme:** K8s/ECS’e geçiş.

---

## ADR-017 — İleride servis ayrıştırma kriterleri

**Bağlam:** Modüler monolit bilinçli; körü mikroservis yok.

**Karar:** Ayrıştırma yalnız şu kanıtlardan biriyle:

1. Bağımsız ölçek ihtiyacı (CPU video vs API)
2. Ayrı güvenlik/compliance sınırı
3. Ayrı ekip sahipliği ve deploy ritmi
4. Veri tutarlılığı sınırları bozulmadan ayrılabiliyorsa

İlk adaylar: `worker` medya; `payments` (hala ledger ile sıkı sözleşme).

**Neden:** Erken karmaşıklığı önlemek.

**Alternatifler:** Hepsini peşinen ayırmak.

**Olumlu:** Maliyet kontrolü.
**Olumsuz:** Geç ayrıştırmada dikkatli bounded context gerekir.

**Yeniden değerlendirme:** Her major ölçek olayından sonra.

---

## ADR-018 — Veritabanı ve ORM

**Bağlam:** İlişkisel geo + finans.

**Karar:** PostgreSQL + Drizzle ORM + drizzle-kit. Aşama 02’de ürün migration yok; tooling doğrulanır. Migration politikası ADR-022.

**Neden:** SQL kontrolü ve typed schema.

**Alternatifler:** Prisma; MongoDB.

**Olumlu:** Şeffaf sorgular.
**Olumsuz:** Daha az magic DX.

**Yeniden değerlendirme:** Yalnız Aşama 02 başı öncesi ORM değişimi (ledger ilkeleri sabit).

---

## ADR-019 — API stili (same-origin REST)

**Bağlam:** Cookie session; webhook; PWA.

**Karar:** Tarayıcı `/api/v1/...` same-origin; reverse proxy NestJS’e iletir. Zod + OpenAPI. GraphQL yok.

**Neden:** Cookie güvenliği ve basit istemci modeli.

**Alternatifler:** Cross-origin API + CORS credential; GraphQL.

**Olumlu:** Host-only cookie, `Path=/`.
**Olumsuz:** Proxy yapılandırması gerekir.

**Yeniden değerlendirme:** Native app ayrı auth.

---

## ADR-020 — Session store ve same-origin API

**Bağlam:** Birden fazla session seçeneği belirsizlik yaratıyordu.

**Karar:**
- Authoritative session: PostgreSQL
- DB’de token hash; cookie opaque
- Redis yalnız rate limit / kısa cache / opsiyonel session lookup hızlandırma
- Redis flush session’ları silmez
- Revoke: logout, şifre değişimi, yaptırım, güvenlik
- Cookie: HttpOnly; Secure (staging/prod); SameSite=Lax; host-only; **`Path=/`**; production domain-wide yok
- Browser → `/api/v1/*` → proxy → NestJS

**Neden:** Dayanıklılık + CSRF/XSS dengesi; session hem sayfa hem `/api/v1` için gerekli olduğundan Path=/.

**Alternatifler:** Redis SoT; subdomain API + Domain cookie; Path=/api (sayfa isteklerinde cookie gönderilmez — reddedildi).

**Olumlu:** Tek net model.
**Olumsuz:** Proxy zorunlu.

**Yeniden değerlendirme:** Multi-region session ihtiyacı.

---

## ADR-021 — (ADR-006 ile birleşik not) Resource assignment modeli

Bu karar ADR-006’da kilitlenmiştir. Ek uygulama notu: membership tabloları (`platform_role_assignments`, `organization_memberships`, `group_memberships`) ayrı tutulur; UI “rol seçici” global enum sunmaz.

---

## ADR-022 — Forward-only migration stratejisi

**Bağlam:** Production rollback migration’ları riskli; boş meta migration faydasız.

**Karar:**
- Production forward-only
- Geri dönüş = forward fix migration
- expand → migrate/backfill → contract
- Destructive: açık onay + doğrulanmış backup
- Deploy öncesi compatibility kontrolü
- CI: üretim tutarlılığı/drift; production apply ayrı adım
- Container start’ta kontrolsüz migrate yok
- Aşama 02: migration dosyası yok; Drizzle tooling doğrulanır
- İlk gerçek migration: ilk domain tabloları (Aşama 04+)

**Neden:** Güvenli şema evrimi.

**Alternatifler:** Auto down-migration; start’ta migrate.

**Olumlu:** Kontrollü release.
**Olumsuz:** Hotfix disiplini.

**Yeniden değerlendirme:** Yok (sürekli geçerli).

---

## ADR-023 — Provider secret storage

**Bağlam:** PayTR/Shopier/Google/Apple secret’ları admin’den yönetilecek.

**Karar:**
- Enable/disable admin’den
- Plaintext yok; envelope encryption
- Master key yalnız secret manager/env (DB’de değil)
- Kayıttan sonra admin’de yalnız maskeli son karakterler
- Rotation destekli; her değişiklik audit
- Secret log/API/error’da yok
- webhook_secret ≠ api_credential alanları
- Enable öncesi configuration validation
- Aç/kapa, secret güvenliğini zayıflatmaz

**Neden:** Secret sızıntısı ve yanlış yapılandırma riski.

**Alternatifler:** Secret’ları yalnız env’de tutmak (admin UI’sız); plaintext DB.

**Olumlu:** Operasyonel esneklik + güvenlik.
**Olumsuz:** KMS/envelope karmaşıklığı.

**Yeniden değerlendirme:** Harici secret manager UI entegrasyonu.

---

## ADR-024 — Geo repository enforcement ve RLS decision gate

**Bağlam:** Geo filtrenin geliştirici hafızasına bırakılması sızıntıya yol açar; RLS’nin Aşama 21’e ertelenmesi geç kalır.

**Karar:**
- Geo-scoped erişim zorunlu `ViewerScope` + merkezi policy/query builder
- Controller doğrudan geo tablo sorgulamaz
- Negatif cross-province integration test Aşama 05+
- Admin bypass açık ve auditli
- **En geç Aşama 05 başlamadan önce** güvenlik spike: PostgreSQL RLS ek savunma olarak kullanılacak mı?
- Spike sonucu bu ADR’ye “RLS: adopt | defer-with-rationale” olarak işlenir; sessiz erteleme yok

**Neden:** Savunma derinliği kararı erken verilmeli.

**Alternatifler:** Yalnız app filter; RLS’yi 21’e bırakmak.

**Olumlu:** Bilinçli güvenlik katmanı seçimi.
**Olumsuz:** Spike eforu.

**Yeniden değerlendirme:** Spike tamamlandığında (zorunlu).

---

## Karar özeti tablosu

| ADR | Karar |
|---|---|
| 001 | Modüler monolit |
| 002 | pnpm monorepo |
| 003 | Next.js + NestJS + Worker |
| 004 | Tema referans-only, no jQuery/Bootstrap runtime |
| 005 | PG session (token hash) + Argon2id + OAuth hazır/kapalı |
| 006 | Platform roles ⊥ org/group assignments |
| 007 | ViewerScope geo repositories |
| 008 | Append-only ledger; payable ≠ wallet; no organizer wallet |
| 009 | Adapter + scoped idempotency + webhook rules |
| 010 | S3-compatible storage |
| 011 | BullMQ workers |
| 012 | SSE now, Push later |
| 013 | PWA shell cache; private API not cached; user-scoped offline in Stage 20 |
| 014 | TR default URL; /en /de prefixes |
| 015 | Targeted tests; full E2E at milestones |
| 016 | Container CI/CD; separate migrate step; Mailpit |
| 017 | Extract services only with evidence |
| 018 | PostgreSQL + Drizzle; no Stage 02 migration |
| 019 | Same-origin REST `/api/v1` |
| 020 | PG authoritative session + cookie rules |
| 021 | Assignment tables note (see 006) |
| 022 | Forward-only migrations |
| 023 | Envelope-encrypted provider secrets |
| 024 | Geo enforcement + RLS spike before Stage 05 |
