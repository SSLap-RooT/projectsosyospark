# SosyoSpark — Aşama 02 Handoff

**Belge:** `06_PHASE_02_HANDOFF.md`  
**Aşama:** 02 — Monorepo ve geliştirme altyapısı  
**Durum:** REVIEW_REQUIRED

---

## 1. Oluşturulan monorepo yapısı

```text
apps/
  web/                 @sosyospark/web      Next.js App Router
  api/                 @sosyospark/api      NestJS (/api/v1)
  worker/              @sosyospark/worker   BullMQ/Redis iskeleti
packages/
  config/              @sosyospark/config           Zod env doğrulama
  contracts/           @sosyospark/contracts        Health Zod sözleşmeleri
  database/            @sosyospark/database         Drizzle bağlantı altyapısı
  eslint-config/       @sosyospark/eslint-config
  typescript-config/   @sosyospark/typescript-config
  test-utils/          @sosyospark/test-utils       Redis/MinIO test yardımcıları
infrastructure/
  docker/docker-compose.yml
  scripts/             deps + health yardımcıları
.github/workflows/ci.yml
```

Workspace paketleri yalnızca package dependency üzerinden birbirine bağlanır.

---

## 2. Sabitlenen sürümler

| Bileşen          | Sürüm                                      |
| ---------------- | ------------------------------------------ |
| Node.js          | 22 (Active LTS; kurulumda 22.23.1)         |
| pnpm             | 9.15.9 (`packageManager`)                  |
| TypeScript       | 5.9.3                                      |
| Next.js          | 15.5.21                                    |
| React            | 19.x                                       |
| NestJS           | 11.1.28                                    |
| BullMQ           | 5.81.2                                     |
| Drizzle ORM      | 0.44.7                                     |
| Zod              | 3.25.76                                    |
| Turborepo        | 2.10.6                                     |
| PostgreSQL image | `postgres:16.9-alpine`                     |
| Redis image      | `redis:7.4.3-alpine`                       |
| MinIO image      | `minio/minio:RELEASE.2025-04-22T22-12-26Z` |
| MinIO client     | `minio/mc:RELEASE.2025-04-16T18-13-26Z`    |
| Mailpit          | `axllent/mailpit:v1.24.1`                  |
| Docker Engine    | 29.x (kurulum ortamı)                      |
| Docker Compose   | v5.x plugin                                |

---

## 3. Servis portları (127.0.0.1)

| Servis        | Port |
| ------------- | ---- |
| Web           | 3000 |
| API           | 4000 |
| PostgreSQL    | 5432 |
| Redis         | 6379 |
| MinIO API     | 9000 |
| MinIO Console | 9001 |
| Mailpit SMTP  | 1025 |
| Mailpit UI    | 8025 |

---

## 4. Çalıştırma komutları

```bash
pnpm install
pnpm deps:up
pnpm dev:api
pnpm dev:worker
pnpm dev:web
pnpm health:api
pnpm health:worker
pnpm check
pnpm test:integration
pnpm deps:down
```

---

## 5. Doğrulanan testler

1. Environment doğrulama unit testleri (`@sosyospark/config`)
2. Health response contract unit testleri (`@sosyospark/contracts`)
3. API live endpoint integration testi
4. API ready endpoint integration testi
5. Bağımlılık down iken ready → HTTP 503
6. Database ping integration testi
7. Redis bağlantı integration testi
8. MinIO bağlantı / private bucket testi
9. Worker Redis/BullMQ health integration testi
10. Web StatusPage smoke/render testi

---

## 6. CI kapsamı

`.github/workflows/ci.yml`:

- checkout, Node 22, Corepack/pnpm, pnpm cache
- `pnpm install --frozen-lockfile`
- format check, lint, typecheck, unit tests, build
- Docker Compose config doğrulaması
- API health integration (CI ortam secret’ları ile; production secret yok)
- `continue-on-error` kullanılmaz

---

## 7. Aşama 02’de özellikle yapılmayanlar

- Auth / kayıt / giriş
- Kullanıcı, session veya ürün tabloları
- Migration dosyası üretimi
- SocialV tema uygulaması / `reference-ui` kopyalama
- Sosyal akış, gönderi, grup, etkinlik
- Ödeme entegrasyonu
- PWA service worker
- Caddy/Nginx, domain, SSL
- Staging/production deploy
- Git commit / push

---

## 8. Bilinen sınırlamalar

- Worker henüz ürün job’u çalıştırmaz; Redis doğrulama + health-check iskeletidir.
- Drizzle migration tooling hazır; ilk migration Aşama 04+ domain tablolarıyla gelecektir.
- Same-origin `/api/v1` şu an Next.js rewrite ile sağlanır; staging/prod reverse proxy sonraki aşamalarda.
- Bağımlılık portları host’ta `127.0.0.1` ile sınırlıdır; public internete açılmaz.

---

## 9. Aşama 03’e geçiş şartları

1. Local stack health yeşil (`live`/`ready` 200)
2. `pnpm check` ve integration testler geçiyor
3. Migration dosyası üretilmemiş olduğu doğrulanmış
4. Bu handoff ve Aşama 02 çıktısı REVIEW_REQUIRED ile onaylanmış

**Aşama 03 kapsamı (yol haritası):** SocialV görsel dilinden token’lı tasarım sistemi + mobil/PWA kabuğu (`packages/ui`, tipografi, alt tab bar, manifest + shell-only SW). Auth ve ürün verisi yok.
