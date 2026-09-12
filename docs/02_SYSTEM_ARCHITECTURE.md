# SosyoSpark — Sistem Mimarisi

**Belge:** `02_SYSTEM_ARCHITECTURE.md`
**Aşama:** 01
**Ürün:** SosyoSpark (`sosyospark.com`)
**Durum:** Ana mimari seçildi — exact paket sürümleri kurulum aşamasında LTS/kararlı olarak kilitlenecek

---

## 1. Karar matrisi (en fazla üç yaklaşım)

| Ölçüt (1–5) | A) Next.js fullstack monolit | B) TS modüler monolit: Next.js + NestJS + Worker | C) Mikroservisler (gün 1) |
|---|---|---|---|
| İlk teslim hızı | 5 | 4 | 1 |
| Domain sınır netliği | 2 | 5 | 5 |
| Finans/ledger güvenliği | 2 | 5 | 4 |
| Worker/medya ayrımı | 2 | 5 | 5 |
| Operasyonel sadelik | 4 | 4 | 1 |
| İleride ayrıştırma | 2 | 5 | 5 |
| Ekip maliyeti | 5 | 4 | 1 |
| **Toplam** | **22** | **32** | **22** |

**Seçim: B — TypeScript modüler monolit (pnpm monorepo; Next.js web; NestJS API; BullMQ worker).**

**Gerekçe:** Ürün kuralları backend’de zorunlu; finansal ledger, webhook idempotency, bölgesel izolasyon ve medya işleme ayrı process ister. Mikroservis erken maliyeti gereksiz. Saf Next.js fullstack finans ve uzun süren işler için sınır belirsizliği yaratır.

---

## 2. Ana mimari özeti

| Konu | Karar |
|---|---|
| Mimari stil | Modüler monolit, net domain modülleri |
| Repo | **Monorepo** (pnpm workspaces + Turborepo) |
| Dil | TypeScript uçtan uca (strict) |
| Frontend | Next.js App Router (React) + PWA |
| Backend | NestJS (modüler) |
| API | REST + OpenAPI 3; JSON |
| Validasyon | Zod (shared) → Nest pipes / FE form |
| DB | PostgreSQL |
| ORM | Drizzle ORM + drizzle-kit migrations |
| Auth | PostgreSQL-backed session (token hash); Argon2id; same-origin cookie |
| OAuth hazırlık | Google + Apple provider adapter’ları; başlangıçta kapalı |
| Cache | Redis (rate limit, kısa cache; session için authoritative değil) |
| Queue / Worker | BullMQ (Redis) + `apps/worker` |
| Realtime | SSE (bildirim); ileride Web Push |
| Object storage | S3 uyumlu (MinIO local; R2/S3 prod) |
| CDN | Cloudflare (veya eşdeğer) |
| i18n | next-intl (TR/EN/DE); URL: TR varsayılan, `/en` `/de` prefix |
| Para | Kuruş cinsinden `bigint` / integer; floating yok |
| Browser API | Same-origin `/api/v1/...` → reverse proxy → NestJS |

Exact semver’ler Aşama 02’de `package.json` kilitleriyle sabitleyecek. Politika: Node.js Active LTS, PostgreSQL son kararlı major, bağımlılıklarda kararlı (non-beta) sürüm.

---

## 3. Repository yapısı

```text
/opt/sosyospark/app
├── apps/
│   ├── web/                 # Next.js — kullanıcı + rol panelleri (route groups)
│   ├── api/                 # NestJS — HTTP API, webhooks, SSE
│   └── worker/              # BullMQ consumers (media, mail, payments settle, etc.)
├── packages/
│   ├── shared/              # Zod şemaları, DTO tipleri, para util, hata kodları
│   ├── db/                  # Drizzle schema, migrations, seed
│   ├── auth/                # Session, password, OAuth adapter arayüzleri
│   ├── config/              # Env şeması (Zod), feature flags
│   └── ui/                  # Tasarım sistemi bileşenleri (web’e bağlı)
├── reference-ui/            # Lisanslı SocialV — salt okunur referans
├── docs/                    # Ürün + mimari belgeler
├── docker/                  # Compose, Dockerfile’lar (Aşama 02+)
├── scripts/                 # DX yardımcıları
├── pnpm-workspace.yaml
├── turbo.json
└── package.json
```

**Monorepo: evet.** Tek PR’da sözleşme + FE + BE değişir; domain paketleri ileride servis olarak ayrılabilir.

---

## 4. Süreç ve sorumluluklar

| Süreç | Sorumluluk |
|---|---|
| `apps/web` | UI, PWA, i18n, SEO; tarayıcıdan yalnız same-origin `/api/v1/...` |
| `apps/api` | Auth, RBAC+scope, domain use-case, webhook, SSE, rate limit |
| `apps/worker` | Görsel/video, e-posta, bildirim fan-out, ödeme settle, ihale timeout, spam tarama |
| `packages/db` | Şema, migration tooling, transaction helper, geo-scoped repositories |
| `packages/shared` | Sözleşmeler; FE/BE aynı Zod |

**Domain kuralları yalnız UI’da uygulanmaz.** API her mutasyonda ve sorguda il/ilçe, rol, görünürlük ve finans kurallarını uygular. Geo-scoped tablolara controller doğrudan erişmez.

---

## 5. API yaklaşımı (same-origin)

- **Tarayıcı yolu:** `/api/v1/...` (tek origin)
- **Proxy:** Reverse proxy (local/staging/prod) `/api/*` isteklerini NestJS’e iletir; Next.js sayfa/SSR’ı sunar
- **İç Nest path:** `/v1/...` (proxy strip veya Nest global prefix ile hizalanır)
- **Sözleşme:** OpenAPI; `packages/shared` Zod
- **Hata modeli:** `{ code, message, details?, requestId }`
- **Kimlik:** Session cookie (aşağıda); CSRF için SameSite=Lax + origin/referer kontrolü; gerekirse double-submit
- **Uygulama idempotency:** `(actor_id, operation, idempotency_key)` + `request_hash`; payload uyuşmazlığında conflict
- **Webhook benzersizliği:** `(provider, provider_event_id)` composite unique
- **Sayfalama:** Cursor (akış, bildirim); admin’de offset kabul
- **Dosya yükleme:** Presigned URL → object storage

GraphQL seçilmedi.

---

## 6. Veri katmanı ve migration

| Öğe | Karar |
|---|---|
| DB | PostgreSQL (tek birincil; read replica ileride) |
| ORM | Drizzle |
| Migration stratejisi | **Forward-only** (ADR-022); production’da otomatik rollback yok |
| İlk migration | Aşama 02’de migration yok; ilk gerçek domain tablolarıyla gelir (Aşama 04+) |
| CI | Migration üretim tutarlılığı / drift kontrolü; production apply ayrı release adımı |
| Deploy | Container start’ta kontrolsüz migrate yok; önce compatibility, sonra gözlemlenebilir migrate, sonra app |
| Şema değişimi | expand → migrate/backfill → contract; destructive için onay + doğrulanmış backup |
| Para alanları | `amount_kurus BIGINT` |
| Zaman | `timestamptz` UTC; UI’da Europe/Istanbul |
| Soft delete | Kullanıcı içeriği için; **ledger asla silinmez** |
| Geo FK | `province_id` / `district_id` FK + bileşik index stratejisi (bkz. §8b) |

---

## 7. Kimlik doğrulama ve oturum (kesin)

| Öğe | Karar |
|---|---|
| Birincil giriş | E-posta + şifre |
| Şifre | Argon2id |
| **Session store** | **PostgreSQL authoritative** |
| Token saklama | Cookie’de opaque token; DB’de **yalnız hash** |
| Redis | Session için ana kaynak **değil**; isteğe bağlı lookup cache. Redis silinse geçerli session kaybolmaz |
| Revoke | Logout, şifre değişikliği, yaptırım, güvenlik olayında session invalidate |
| Cookie | `HttpOnly`; staging/prod `Secure`; `SameSite=Lax`; **host-only**; **`Path=/`** (sayfalar + `/api/v1`); production’da domain-wide cookie **yok** |
| Oturum süresi | Sliding + absolute max; admin daha kısa |
| E-posta doğrulama | Altyapı erken; zorunluluk Aşama 21 |
| Google / Apple | Provider interface; admin enable/disable; secret envelope encryption (ADR-023); başlangıç kapalı |

---

## 8. Platform rolleri vs kaynak atamaları (kesin)

**Platform rolleri / atamaları** (global enum — birbirine karıştırılmaz):

- `standard_user`
- `super_admin`
- `province_admin` (+ regional scope: province)
- `district_admin` (+ regional scope: district)

**Organizasyon türleri** (kullanıcı rolü değildir):

- `business`
- `municipality`
- `university`
- `institution`

**Organizasyon içi scoped roller:** `owner` | `admin` | `staff`
**Grup içi scoped roller:** `owner` | `admin` | `moderator` | `member`

Belediye/üniversite = organizasyon türü + kullanıcıya org assignment.
İşletme sahibi/personeli ve grup yöneticisi = global platform rolü değil; ilgili business/group kaynağına scoped assignment.
Tek hesap birden fazla assignment taşıyabilir. İl/ilçe admin yalnız `super_admin` atar.

**Yetki kontrol sırası:**

1. authenticated identity
2. account / sanction state
3. platform permission
4. regional scope
5. organization / group resource assignment
6. resource ownership
7. geo visibility

---

## 8b. Coğrafi izolasyon (kesin)

- Geo-scoped repository/query işlemleri zorunlu `ViewerScope` alır.
- Controller geo-scoped tabloyu doğrudan sorgulamaz; merkezi policy + query builder kullanılır.
- `province_id` / `district_id` FK; sık filtreler için `(province_id, district_id, created_at)` vb. index.
- Başka il için negatif integration testler Aşama 05’ten itibaren zorunlu.
- Admin scope bypass yalnız açık, auditli ayrı policy; `super_admin` dışı kapsam dışı sorgu üretemez.
- **PostgreSQL RLS:** Aşama 21’e ertelenmez. En geç **Aşama 05 başlamadan önce** güvenlik spike’ı ile “ek savunma katmanı olarak kullanılacak / kullanılmayacak” kararı ADR güncellemesiyle kilitlenir.

---

## 9. Cache, queue, worker, realtime

| Katman | Teknoloji | Kullanım |
|---|---|---|
| Cache | Redis | Rate limit, kısa süreli cache, feature flags; opsiyonel session lookup hızlandırma |
| Queue | BullMQ | `media.process`, `mail.send`, `notify.dispatch`, `payment.reconcile`, `auction.payment_deadline`, `moderation.scan` |
| Worker | `apps/worker` | API’den ayrı ölçeklenir |
| Realtime | SSE `/api/v1/notifications/stream` | Uygulama içi bildirim |
| Push (sonra) | Web Push + FCM/APNs köprüsü | Aşama 20; SW hazır |

---

## 10. Medya, storage, CDN

| Öğe | Karar |
|---|---|
| Object storage | S3 API |
| Public medya | CDN üzerinden imzalı veya public bucket path |
| Gizli belgeler | Private bucket; kısa ömürlü signed URL; vergi levhası asla public değil |
| Görsel | `sharp` worker: decode, EXIF strip, varyantlar, AVIF/WebP |
| Video | `ffmpeg` worker: transcode, poster, süre limiti; kuyruk zorunlu |
| Virus/malware | Genişletilebilir tarama hook (ClamAV veya bulut); fail-closed politika seçilebilir |
| CDN | Cloudflare; cache key varyantlara göre |

---

## 11. PWA, i18n, SEO (dil URL kesin)

| Öğe | Karar |
|---|---|
| PWA | Web app manifest + Service Worker (Serwist veya eşdeğer) |
| **SW cache (Aşama 03)** | Yalnız uygulama kabuğu + güvenli statik dosyalar |
| **Authenticated API** | Oturum gerektiren API cevapları başlangıçta Cache Storage’a **yazılmaz** |
| **Kullanıcı verisi** | Feed, profil, bildirim, finans ortak/anonim cache’e alınmaz |
| **Offline içerik** | Önceden görüntülenen kullanıcı içeriklerinin çevrimdışı desteği **Aşama 20**; kullanıcı-scope’lu cache namespace (`userId` bağlı) |
| **Cache temizliği** | Logout, hesap değişimi, yaptırım, session revoke → kullanıcı offline cache temizlenir |
| **Asla cache yok** | Finans, özel belgeler, admin verileri, QR secret, ödeme cevapları offline cache’e alınmaz |
| **SW güncelleme** | Eski SW sürümleri kontrollü temizlenir; güvenli reload prompt |
| Offline create | **Yok** |
| i18n | Yalnız UI ve sistem metinleri; kullanıcı içerikleri çevrilmez |
| SEO | Coğrafi URL SSR/SSG hibrit; private sayfalar `noindex` |
| **Locale URL** | TR varsayılan **prefix yok**: `/antalya/muratpasa`. EN: `/en/antalya/muratpasa`. DE: `/de/antalya/muratpasa`. `/tr` zorunlu değil |
| Locale cookie | Tercih saklar; **canonical URL’nin yerini almaz** |

---

## 12. Gözlemlenebilirlik, secret ve güvenlik operasyonu

| Öğe | Karar |
|---|---|
| Log | Yapılandırılmış JSON (pino); PII ve secret redact |
| Hata | Sentry (veya eşdeğer) FE+BE+worker |
| Metrik | Prometheus + Grafana |
| Tracing | OpenTelemetry |
| Audit | `audit_events` append-only; admin finans ve provider secret değişiklikleri zorunlu |
| Rate limit | Redis token bucket |
| Spam | Heuristik + rate + kuyruk |
| **Provider secrets** | Plaintext yok; DB’de envelope encryption; master key yalnız secret manager/env; admin’de maskeli son karakterler; rotation; webhook secret ≠ API credential; enable öncesi config validation; log/API/error’da secret yok (ADR-023) |
| App secrets | Env + secret manager; repo’da yok |
| Health | `/health/live`, `/health/ready` |

---

## 13. Ortamlar ve Docker

| Ortam | Amaç |
|---|---|
| Local | Docker Compose: Postgres, Redis, MinIO, **Mailpit**; `pnpm dev` |
| Staging | Prod benzeri; test ödeme sandbox; ayrı DB |
| Production | Ayrı hesap/proje; secret manager; yedekleme açık |

Docker: multi-stage Dockerfile per app; Compose local+staging; prod’da container orchestration (başlangıçta tek VM/compose; büyümede K8s kriteri ADR’de).

---

## 14. CI/CD, yedekleme, ölçek

| Öğe | Karar |
|---|---|
| CI | lint, typecheck, unit, migration drift/tutarlılık (apply değil), kilometre taşlarında e2e |
| CD | Staging otomatik; prod manuel onay |
| Production migrate | Ayrı, gözlemlenebilir release adımı; app container start’ta migrate yok |
| Yedek | Postgres günlük tam + WAL/PITR; object storage versioning |
| Geri yükleme | Aylık restore tatbikatı (Aşama 21’de zorunlu kanıt) |
| Ölçek | Önce dikey; sonra web/api/worker ayrı; DB read replica; cache; kuyruk |

---

## 15. Diyagramlar

### 15.1 Sistem bileşenleri

```mermaid
flowchart TB
  subgraph Clients
    Browser[Mobil/Desktop PWA]
  end

  subgraph Edge
    CDN[CDN / WAF]
    Proxy[Reverse Proxy same-origin]
  end

  subgraph Apps
    Web[apps/web Next.js]
    API[apps/api NestJS]
    Worker[apps/worker BullMQ]
  end

  subgraph Data
    PG[(PostgreSQL sessions+data)]
    Redis[(Redis cache/queue)]
    S3[(S3 / MinIO)]
  end

  subgraph External
    PayTR[PayTR]
    Shopier[Shopier]
    SMTP[E-posta]
    OAuth[Google/Apple - kapalı]
  end

  Browser --> CDN --> Proxy
  Proxy -->|pages| Web
  Proxy -->|/api/v1/*| API
  API --> PG
  API --> Redis
  API --> S3
  Worker --> Redis
  Worker --> PG
  Worker --> S3
  Worker --> SMTP
  API --> PayTR
  API --> Shopier
  PayTR -->|webhook| API
  Shopier -->|webhook| API
  API -.-> OAuth
```

### 15.2 Kullanıcı isteği veri akışı

```mermaid
sequenceDiagram
  participant U as Kullanıcı PWA
  participant P as Reverse Proxy
  participant W as Next.js
  participant A as NestJS API
  participant Auth as Session PG
  participant Dom as Geo Repository
  participant DB as PostgreSQL

  U->>P: GET /antalya/muratpasa
  P->>W: sayfa
  U->>P: GET /api/v1/feed
  P->>A: /v1/feed
  A->>Auth: cookie token → hash lookup
  Auth->>Dom: ViewerScope zorunlu
  Dom->>DB: province/district policy WHERE
  DB-->>Dom: satırlar
  Dom-->>A: DTO
  A-->>U: 200 JSON same-origin
```

### 15.3 Medya yükleme akışı

```mermaid
sequenceDiagram
  participant U as Kullanıcı
  participant A as API
  participant S as Object Storage
  participant Q as BullMQ
  participant W as Worker
  participant DB as PostgreSQL

  U->>A: POST /v1/media/intents (mime, size)
  A->>A: tip/boyut/limit/rol kontrolü
  A->>DB: media=pending
  A->>S: presigned PUT
  A-->>U: uploadUrl + mediaId
  U->>S: PUT dosya
  U->>A: POST /v1/media/{id}/complete
  A->>Q: media.process
  Q->>W: job
  W->>S: indir, tara, transcode/varyant
  W->>DB: media=ready + variants
  W->>Q: notify.optional
```

### 15.4 Ödeme / webhook akışı

```mermaid
sequenceDiagram
  participant U as Kullanıcı/İşletme
  participant A as API
  participant P as PayTR/Shopier
  participant DB as PostgreSQL
  participant L as Ledger

  U->>A: POST /api/v1/... (Idempotency-Key)
  Note over A: unique(actor, operation, key)+request_hash
  A->>DB: payment_intent=created
  A->>P: oturum oluştur
  P-->>U: ödeme UI
  P->>A: webhook raw body
  A->>A: provider→verify signature→amount match
  alt invalid signature
    A-->>P: 4xx + security log (no finance)
  else valid first time
    A->>DB: durable event (provider, event_id)
    A->>L: ledger + wallet projection
    A-->>P: 2xx
  else valid duplicate
    A-->>P: 2xx (no second ledger)
  end
```

### 15.5 Bildirim / worker akışı

```mermaid
flowchart LR
  Domain[Domain event] --> Outbox[outbox / queue publish]
  Outbox --> Q[BullMQ notify.dispatch]
  Q --> Worker[Worker]
  Worker --> DB[(notifications)]
  Worker --> SSE[SSE hub / Redis pubsub]
  SSE --> Client[PWA canlı badge]
  Worker -.-> Push[Web Push - Aşama 20]
```

### 15.6 Deployment mimarisi

```mermaid
flowchart TB
  subgraph Prod
    LB[Load Balancer / CDN]
    WebN[web x N]
    ApiN[api x N]
    WrkN[worker x N]
    PG[(Postgres primary)]
    PGR[(Replica ileride)]
    Redis[(Redis)]
    S3[(Object Storage)]
  end

  LB --> WebN
  LB --> ApiN
  ApiN --> PG
  ApiN --> Redis
  ApiN --> S3
  WrkN --> PG
  WrkN --> Redis
  WrkN --> S3
  PG -.-> PGR
```

---

## 16. Modül sınırları (API içinde)

NestJS modülleri `packages/db` şemasıyla hizalı domain’lere bölünür (ayrıntı: `03_DOMAIN_SECURITY_FINANCE.md`):

Identity, Users, Profiles, Locations, Friendships, Follows, Posts, Media, Comments, Reactions, Polls, Mentions, Groups, Events, Participations, Waitlists, Tickets, CheckIn, Businesses, Branches, Organizations, Staff, Auctions, Bids, Wallets, Ledger, Payments, PaymentProviders, BankTransfers, Premium, Advertising, Notifications, Moderation, Reports, Sanctions, Appeals, Support, Audit, SystemSettings, Localization.

Her modül: controller (ince) → application service → domain policy → repository.

---

## 17. Sürüm politikası

- Node.js: Active LTS
- PostgreSQL: mevcut kararlı major
- Next.js / NestJS / Drizzle / React: kurulum günündeki kararlı release
- Kilit dosyası: `pnpm-lock.yaml` commit edilir
- Güvenlik yamaları: bağımlılık botu + haftalık review

Exact sürüm pin’leri bu belgede sabitlemez; Aşama 02 kurulumunda yazılır.

---

## 18. Bilinçli reddedilenler

| Seçenek | Neden reddedildi |
|---|---|
| Gün 1 mikroservis | Operasyon ve tutarlılık maliyeti |
| MongoDB birincil DB | Finansal tutarlılık ve ilişkisel geo model için uygun değil |
| Redis authoritative session | Redis silinince oturum kaybı kabul edilmez |
| Cross-origin API + domain-wide cookie | Same-origin `/api/v1` seçildi |
| Municipality/university global user role | Organizasyon türü + scoped assignment |
| Global unique idempotency_key | `(actor, operation, key)` gerekir |
| Floating money | Yasak |
| Tema Bootstrap/jQuery runtime | Taşınmaz |
| Kullanıcı mesajlaşması | Ürün kuralı |
| Offline post create | Ürün kuralı |
| GraphQL gün 1 | Ek karmaşıklık |
| Aşama 02 boş/meta migration | Forward-only; ilk migration gerçek tablolarla |
| Production container-start migrate | Ayrı release adımı |
