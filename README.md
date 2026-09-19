# SosyoSpark

Türkiye odaklı, mobil öncelikli yerel sosyal platform. Bu depo TypeScript modüler monolit mimarisini kullanır: Next.js web, NestJS API, BullMQ worker, paylaşılan Zod sözleşmeleri ve Drizzle veritabanı altyapısı.

## Ön koşullar

- Linux (geliştirme hedefi: Ubuntu 24.04+)
- Node.js 22 (Active LTS) — `.nvmrc` ile sabitlenmiştir
- Corepack + pnpm `9.15.9` (`packageManager` alanı)
- Docker Engine + Docker Compose plugin
- Git

## Kurulum

```bash
cd /opt/sosyospark/app
corepack enable
corepack prepare pnpm@9.15.9 --activate
pnpm install
cp .env.example .env.local   # yoksa; mevcut .env.local üzerine yazmayın
# .env.local içindeki şifreleri güçlü rastgele değerlerle değiştirin
```

## Environment

- `.env.example` — secretsiz örnek değerler (Git’te takip edilir)
- `.env.local` — yerel gerçek değerler (Git’e eklenmez)

Ortam doğrulaması `@sosyospark/config` içinde Zod ile yapılır; eksik/hatalı değerlerde uygulamalar fail-fast çıkar.

## Dependency servislerini başlatma

```bash
pnpm deps:up
pnpm deps:status
pnpm deps:logs
```

Servisler: PostgreSQL, Redis, MinIO (+ bucket init), Mailpit.

## Web / API / Worker

Ayrı terminallerde:

```bash
pnpm dev:api
pnpm dev:worker
pnpm dev:web
```

veya paralel:

```bash
pnpm dev
```

Tarayıcı API istekleri same-origin üzerinden gider:

`/api/v1/...` → Next.js rewrite → NestJS (`API_INTERNAL_URL`)

## Health kontrolü

```bash
pnpm health:api
pnpm health:worker
```

Doğrudan API (yalnız local bind):

- `http://127.0.0.1:4000/api/v1/health/live`
- `http://127.0.0.1:4000/api/v1/health/ready`

Web altyapı durumu: `http://127.0.0.1:3000`

Uygulama kabuğu önizleme:

- `http://127.0.0.1:3000/antalya/muratpasa` (TR)
- `http://127.0.0.1:3000/en/antalya/muratpasa`
- `http://127.0.0.1:3000/de/antalya/muratpasa`
- `http://127.0.0.1:3000/offline`

## PWA (geliştirme)

- Manifest: `/manifest.webmanifest`
- Service worker: `/sw.js` (yalnız production’da register edilir)
- Development’ta mevcut SW kayıtları temizlenir; stale cache sorununu önlemek içindir
- SW yalnız uygulama kabuğu + güvenli statik asset’leri cache eder; `/api/` asla cache’lenmez
- Responsive smoke (sunucu ayaktayken): `pnpm --filter @sosyospark/web smoke:responsive`

## Auth geliştirme (Aşama 04)

```bash
pnpm db:generate   # Drizzle migration üret
pnpm db:migrate    # Migration uygula (ayrı komut; container start’ta yok)
pnpm db:status     # Tablo / migration durumu
pnpm smoke:auth    # Hedefli auth browser smoke (web+api ayaktayken)
```

Auth ekranları: `/kayit`, `/giris`, `/profil`, `/en/register`, `/de/anmelden`, …

## Gönderiler ve ana akış geliştirme (Aşama 06)

```bash
pnpm db:migrate
bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/posts/posts.integration.test.ts
```

Akış route’ları authenticated kullanıcı ve aktif konum gerektirir:

- `/{provinceSlug}/{districtSlug}`
- `/en/{provinceSlug}/{districtSlug}`
- `/de/{provinceSlug}/{districtSlug}`

## Test komutları

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm build
pnpm check
pnpm release:ready
```

### Portable release-ready (local ve CI)

`pnpm release:ready`, CI ile aynı zorunlu zinciri çalıştırır: format, lint,
typecheck, unit, production build, mocked browser Node testleri, deployment
regresyonları, temiz PostgreSQL migration + hash/timestamp ledger + tekrar
migration no-op kontrolü, API (opt-in pasaport dahil), database, worker ve
test-utils integration testleri ve Compose config doğrulaması.

Google Fonts build girdileri kurulum sırasında yalnız izinli HTTPS adreslerinden
alınır; gerçek CSS/WOFF2 dosyaları Next font transport hook'u üzerinden sandbox'a
salt okunur sağlanır. Font hash'leri rapora yazılır; sahte font/fallback kullanılmaz.
Testlerin dış ağı kapalıdır; kurulum için Docker image ve Google Fonts erişimi gerekir.

Linux, Docker, bubblewrap, util-linux, Python 3, Node 22 ve Corepack cache'inde
pnpm 9.15.9 gerekir. Önce `pnpm install --frozen-lockfile` çalıştırılır.
Namespace kurulumunda root veya non-interactive `sudo` gerekir. Komut bypass
parametresi almaz. `pnpm check` daha dar bir geliştirici kontrolüdür; release-ready
yerine geçmez.

Yalnız Git index candidate'ı kabul edilir: untracked dosya veya index ile çalışma
kopyası arasında fark varsa FAIL olur. Index tree OID, temel HEAD commit SHA ve
manifest SHA-256 ayrı raporlanır; staged değişiklikler HEAD commit'i gibi gösterilmez.
Candidate ve kurulu bağımlılıklar geçici alana kopyalanır.
`.env.local`, build çıktıları ve production dosyaları taşınmaz.
Testler yalnız kendilerine ait, port publish etmeyen, dış ağı olmayan disposable
PostgreSQL/Redis/MinIO container'larını kullanır. Docker volume oluşturulmaz veya
silinmez; mevcut container/service restart edilmez. Build/config dönüşümü yalnız
kopyada yapılır. Container'lar ve workspace çıkışta temizlenir. Private rapor
dizini terminalde belirtilir; ham loglar secret-safe kabul edilip yayımlanmamalıdır.

Bu PASS production deploy yetkisi değildir: kurulu control-plane/runner, offline
store, kaynak/lock, immutable rollback, approval, env, migration ve smoke host
preflight'leri production mutation öncesinde ayrıca zorunludur. Gerçek host runtime
offline/browser probları portable suite'e dahil değildir; portable testler bu
host kanıtlarının yerine geçmez.

Versiyonlu sözleşme, kimlikler ve commit oluşturmadan clean candidate kanıtı:
[`infrastructure/validation/RELEASE-CONTRACT.md`](infrastructure/validation/RELEASE-CONTRACT.md).

## Portlar (varsayılan, 127.0.0.1)

| Servis        | Adres            |
| ------------- | ---------------- |
| Web           | `127.0.0.1:3000` |
| API           | `127.0.0.1:4000` |
| PostgreSQL    | `127.0.0.1:5432` |
| Redis         | `127.0.0.1:6379` |
| MinIO API     | `127.0.0.1:9000` |
| MinIO Console | `127.0.0.1:9001` |
| Mailpit SMTP  | `127.0.0.1:1025` |
| Mailpit UI    | `127.0.0.1:8025` |

## Mailpit

UI: [http://127.0.0.1:8025](http://127.0.0.1:8025)  
SMTP: `127.0.0.1:1025`

## MinIO

- API: `http://127.0.0.1:9000`
- Console: `http://127.0.0.1:9001`
- Bucket: `sosyospark` (private; `minio-init` oluşturur)

## Güvenli kapatma

```bash
# uygulamaları Ctrl+C ile durdurun
pnpm deps:down
```

`deps:down` named volume’ları silmez. Volume silme normal geliştirme akışında yoktur.

## Sık karşılaşılan hatalar

1. **Port kullanımda** — `.env.local` içinde ilgili `*_PORT` değerini boş bir porta alın; compose ve uygulamalar aynı dosyayı kullanır.
2. **Ready 503** — `pnpm deps:status` ile container health’lerini kontrol edin; `minio-init` bucket’ı oluşturmuş olmalı.
3. **Env validation hatası** — `.env.local` eksik alan içeriyor olabilir; `.env.example` ile karşılaştırın.
4. **pnpm frozen lockfile** — lockfile’ı güncellemek için bilinçli `pnpm install` çalıştırın; CI `--frozen-lockfile` kullanır.
5. **reference-ui görünürlüğü** — lisanslı tema Git’e eklenmez; symlink yerelde kalır.

## Mimari belgeler

- `docs/00_SOSYOSPARK_URUN_SARTNAMESI_v1.0.md`
- `docs/02_SYSTEM_ARCHITECTURE.md`
- `docs/03_DOMAIN_SECURITY_FINANCE.md`
- `docs/04_IMPLEMENTATION_ROADMAP.md`
- `docs/05_ARCHITECTURE_DECISIONS.md`
- `docs/06_PHASE_02_HANDOFF.md`
- `docs/07_PHASE_03_HANDOFF.md`
- `docs/08_PHASE_04_HANDOFF.md`
