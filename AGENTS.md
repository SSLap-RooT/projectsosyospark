# AGENTS.md

## Çalışma Alanı

- Çalışma dizini: `/opt/sosyospark/app`.
- Paket yöneticisi yalnızca `pnpm`; `npm` veya `yarn` kullanılmaz.
- Repo pnpm workspace + Turborepo monorepo'dur: `apps/*` ve `packages/*`.
- Kullanıcının açık izni olmadan commit veya push yapılmaz.
- Doğrudan `main` dalında geliştirme yapılmaz.

## Önce Okunacak Belgeler

Ürün kapsamı veya mimari kararları değiştirmeden önce ilgili belgeleri oku:

- `docs/00_SOSYOSPARK_URUN_SARTNAMESI_v1.0.md`
- `docs/01_THEME_SCREEN_MAP.md`
- `docs/02_SYSTEM_ARCHITECTURE.md`
- `docs/03_DOMAIN_SECURITY_FINANCE.md`
- `docs/04_IMPLEMENTATION_ROADMAP.md`
- `docs/05_ARCHITECTURE_DECISIONS.md`
- En güncel faz handoff belgesi: `docs/06_PHASE_02_HANDOFF.md`, `docs/07_PHASE_03_HANDOFF.md`, `docs/08_PHASE_04_HANDOFF.md`
- `README.md`

Mevcut mimari kararlar belgeler okunmadan değiştirilmez.

## Yasaklar ve Güvenlik Sınırları

- Docker volume silmek yasaktır.
- `docker compose down -v` çalıştırmak yasaktır.
- Migration reset yasaktır.
- `.env.local`, secret, token ve `reference-ui` Git'e eklenmez.
- SocialV runtime, Bootstrap/jQuery tema kodu veya demo içerik uygulamaya taşınmaz; tema yalnız görsel referanstır.
- İş tamamlanmadan başarı raporu verilmez.
- Test çalıştırılmadıysa çalıştırılmış gibi raporlanmaz.

## Mimari Değişmezler

- Session için PostgreSQL authoritative kaynaktır; Redis session source of truth değildir.
- Controller içinde ham coğrafi erişim yapılmaz; geo-scoped erişim merkezi policy/repository ve `ViewerScope` üzerinden korunur.
- Finansal kayıtlar append-only, çift taraflı ledger yaklaşımını korur; kayıtlar silinmez, düzeltmeler reversal/compensating entry ile yapılır.
  - Operator-authorized demo/test reset: Production verilerinin tamamının demo/test/mock olduğu operatör tarafından açıkça onaylanmışsa, korunacak hesap(lar) açıkça belirtilmişse ve işlem öncesinde doğrulanmış tam veritabanı backup’ı alınmışsa, yalnız bu kontrollü reset kapsamında kullanıcıya bağlı finansal/payment/ledger test kayıtları dahil demo veriler fiziksel olarak temizlenebilir. Bu istisna gerçek müşteri veya belirsiz finansal kayıtlar için geçerli değildir.
- Para alanlarında floating point kullanılmaz; kuruş bazlı integer/`BIGINT` yaklaşımı korunur.
- Authenticated API cevapları, finans, admin, özel belge, QR ve ödeme verileri PWA cache'e alınmaz.

## Geliştirme İlkeleri

- Her görev küçük, bağımsız ve doğrulanabilir tutulur.
- Ürün kuralları yalnız UI'da uygulanmaz; backend enforcement zorunludur.
- Shared sözleşmeler için `packages/contracts`, env doğrulama için `packages/config`, veritabanı için `packages/database` sınırları korunur.
- UI değişikliklerinde mobil öncelik, safe-area, 44px dokunma hedefi ve erişilebilirlik korunur.
- Kullanıcının görsel olarak kabul etmediği UI tamamlandı sayılmaz.

## Git ve Değişiklik Güvenliği

- Her görevin başında `git branch --show-current` ve `git status --short` kontrol edilir.
- `git reset --hard`, `git clean -fd`, force push ve izinsiz rebase yasaktır.
- Kullanıcıya ait mevcut değişiklikler geri alınmaz veya üzerine yazılmaz.
- Paket sürümleri ve `pnpm-lock.yaml`, görev açıkça gerektirmedikçe değiştirilmez.
- Uygulanmış migration dosyaları sonradan yeniden yazılmaz; yeni değişiklik için yeni forward-only migration üretilir.
- Secret, parola, session token, cookie değeri veya `.env.local` içeriği terminal çıktısına ve rapora yazılmaz.
- Önceki IDE veya handoff belgelerindeki test sonuçları bağımsız doğrulanmış sayılmaz.
- Bir sonraki faza yalnız mevcut faz teknik ve görsel kabulden geçtikten sonra başlanır.

## Doğrulama Sırası

Önce değişikliğe en yakın hedefli testleri çalıştır. Ardından uygun olduğunda:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm build
git diff --check
```

Geniş doğrulama için:

```bash
pnpm check
```

Browser smoke testleri gerekiyorsa ilgili servislerin ayakta olduğunu doğrula ve sonucu açıkça raporla.
