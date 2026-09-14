# Release pipeline incelemesi — 2026-09-14

## Kapsam ve sonuç

Bu kayıt production deploy veya kurulum onayı değildir. Tam pipeline
sertifikasyonu **tamamlanmamıştır**. Disposable PostgreSQL ve gerçek disposable
uçtan uca deployment çalıştırılmadan unit test başarısı sertifikasyon sayılmaz.

Başlangıçta canonical workspace temiz `main` idi; fetch sonrasında HEAD ve
origin/main `d30f3613869caf104a72a3b03db3ca11d3ced12a` olarak doğrulandı.
`97ee058229b2033b67bab79d48376ad2eb5dc725` ancestor kontrolü başarılıdır.

## Koddan execution haritası

- `/usr/local/sbin/sosyospark-deploy`: kurulu isolated Python bootstrap;
  mutable candidate implementation değildir. `bootstrap.py` bunun kaynak
  artifact'ıdır; değiştirilmesi kurulu bootstrap'ı değiştirmez.
- `approval-request.py`: unprivileged, clean exact SHA checkout'tan UNTRUSTED
  istek üretir. False compatibility ve REVIEW_REQUIRED değerleri onay değildir.
  Independent review resolved compatibility, candidate, SHA, manifest ve expiry
  değerlerini doğrulamalıdır; istek üretimi bağımsız review yerine geçmez.
- Approval install/renew: reviewed artifact SHA256, canonical yollar, private
  dosyalar, source/tooling fingerprint, commit/tree kontrolü; canonical lock,
  renewal CAS, eski approval archive, atomik yayınlama.
- Bootstrap `approval -> stage -> launch`: candidate yalnız veri olarak okunur;
  no-follow dosya erişimi, SHA256 ve Git tree eşleşmesinden sonra unique trusted
  staging oluşturulur. `command()` yalnız staging içindeki `controlled.py`yi
  çalıştırır. Candidate içindeki kod doğrudan import edilmez.
- `controlled.py`: stage proof ile güncel trusted approval eşitliğini, expiry ve
  staged dosyaları yeniden doğrular. Established current zorunludur. Detached
  adapter ve prepare kaynağı trusted staged implementation'a bağlanır.
- `detached.py`: start transient unit'i başlatır; service canonical deployment
  lock altında `deploy.workflow` çalıştırır. Preflight aynı lock'u kullanır.
- Preflight: snapshot/seal/env, 2816 MiB resource gate, API/Worker/Web,
  compatibility, forward migration plan, prerequisites ve authenticated smoke
  credentials; preflight-only üretim pointer/service/DB yazmaz.
- Workflow: preflight -> snapshot -> backup -> prepare -> build/seal -> migrate
  -> production gate -> switch -> API -> Worker -> Web -> public -> admin smoke
  -> successful.json. Build script offline frozen install ve serial shared,
  API, Worker, Web build uygular; build.started başarısız snapshot reuse'unu keser.
- Migration: `migration.plan` ordered chain/ledger ve historical gap allowlist
  kullanır; pending varsa apply, ardından exact verify. Eski API/yeni schema,
  yeni API/eski schema ve Worker compatibility bağımsız approval sözleşmesidir;
  boolean onay tek başına canlı compatibility testi değildir.
- Switch önce previous'ı durable yazar, sonra current'ı değiştirir. Rollback
  yalnız state machine'in açık aktivasyon/application regression kanıtıyla
  yetkilendirilir; arbitrary exception otomatik rollback nedeni değildir.
  Rollback old seal/env/current'ı tekrar kontrol eder, pointer'ı geri alır,
  API/Worker/Web restart/validation ve public kontrolünü tamamlar. DB geri alınmaz.
- Final sonuç: successful.json yalnız tüm workflow tamamlanınca oluşur;
  detached phase logu PASS/FAIL verir. Bu mekanizma interrupted/partial cutover
  sonrası her durumda gerçek runtime'ı ayrıntılı raporladığına dair tam
  sertifikasyon sağlamaz; bu madde açık kalmıştır.

## Salt okunur production uzlaştırması

- Current: `20260914T004802Z-bed184b60265`.
- Previous: `20260913T123114Z-d08cab5df085`.
- API, Worker ve Web active/running; launcher ve child CWD'leri current release
  ve ilgili component alt dizinlerine bağlı.
- Local API live/ready 200; local Web ve public HTTPS redirect takip edilince
  200; public API live/ready 200.
- Read-only transaction kullanan mevcut ledger helper: 55 kayıt, pending 0,
  0057 applied. Ordered plan current/previous history ile eşleşti.
- Current seal 33995, previous seal 33962 inventory kaydıyla doğrulandı.
- **Her iki release'te successful.json yok.** Son log Web validate FAIL ile
  bitiyor, fakat şu an üç runtime yeni release'te sağlıklı. Önceki log da API
  validate FAIL ile bitiyor. Runtime sağlığı ile deployment completion metadata
  arasında tutarsızlık var; repair yapılmadı.

## Bu değişiklikte düzeltilen üç hata

1. API ilk örnekte failed/inactive servisi deadline'a kadar retry ediyordu;
   Web/Worker gibi activating dışındaki terminal state artık derhal FAIL.
2. API bütün beklenmeyen HTTP durumlarını startup transient sayıyordu.
   Kalıcı 400/403/404/429/500 artık derhal FAIL; mevcut 503 startup retry,
   connection transport retry, monotonic deadline ve stability korunuyor.
3. API listener satırında doğru PID yanında başka PID bulunmasını kabul
   ediyordu. Web ile aynı exact owner-set kontrolü API'ye de uygulanıyor.

## Doğrulama ve açık kalanlar

- Hedefli API/Web/Worker suite: 47 test başarılı (fake clock; gerçek sleep yok).
- Tam Python deployment suite: 428 test başarılı. Inheritance nedeniyle ortak
  fixture testleri tekrar sayılabilir; sayı benzersiz senaryo sayısı değildir.
- Yeni regresyonlar: API 10 saniye delayed startup, permanent HTTP immediate
  failure, shared listener rejection; terminal-state beklentisi düzeltildi.
- Disposable PostgreSQL migration/compatibility certification çalıştırılmadı.
- Happy-path ve controlled-failure gerçek disposable E2E çalıştırılmadı.
- Tüm A–R lifecycle sınıfları ve final-state ambiguity henüz topluca
  sertifikalandırılmadı. Mevcut unit suite bunun yerine gösterilmemelidir.
- Büyük UX wrapper eklenmedi; request expiry ile reviewed approval expiry
  karıştırılmamalı. Prepare çıktısı deploy onayı veya kalıcı READY sayılmaz.
- Production, approval.json, systemd, Nginx, Docker ve pointer mutasyonu yok;
  paket kurulumu, process kill veya production build yok.

## Devam incelemesi — doğrulanmış ek kanıtlar

Branch `fix/release-pipeline-hardening`, başlangıç commit'i
`d043259bb71184f40a2edc4978d5da0b50f1795c`; başlangıç worktree temizdi.
Controller veya ortak helper bu devam incelemesinde değiştirilmedi.

### Completion marker semantiği

`deploy.workflow`, `successful.json` dosyasını yalnız migration, switch,
üç servis validation, public kontrol ve varsa authenticated smoke tamamlandıktan
sonra exclusive create ile yazar. Dosya runtime'ın anlık sağlık kaydı değil,
o deployment denemesinin bütün aşamalarının tamamlanma kanıtıdır.
Rollback başarılı olsa bile deployment exception ile biter; başarılı deployment
marker'ı yazılmaz. Rollback sonucu event logunda PASS veya CRITICAL olur.

`release.validate`, `candidate.validate_candidate`, `release.switch` ve immutable
preflight geçmiş `successful.json` dosyasını zorunlu tutmaz. Seal, dependency,
snapshot, canlı servis ve compatibility kontrollerini kullanırlar. Bu nedenle
historical missing marker tek başına sonraki deploy'u engellemez ve marker repair
gerektirmez. Geçmiş denemeleri PASS göstermek yanlış olur.

Salt okunur loglar previous denemenin `validate_api`, current denemenin
`validate_web` aşamasında FAIL ile bittiğini yeniden doğruladı. Her ikisi de marker
yazımından öncedir. Sonraki canlı sağlık, eski validation anının false-negative
olduğunu tek başına kanıtlamaz: loglarda exception ayrıntısı yoktur. Web startup
yarışıyla uyumludur, fakat kesin tarihsel hata sınıfı kanıtlanmış değildir.

Eksik marker açıklanmıştır; bütün interruption/partial-cutover durumları için
durable final-state metadata sertifikasyonu hâlâ tamamlanmamıştır. Log yazımı
başarısızlığı ile marker yazımı arasındaki atomiklik de henüz garanti edilmemiştir.

### Yeni regresyonlar ve çalıştırma

`test_completion_semantics.CompletionSemanticsTests` içinde altı yeni test:
historical marker olmadan success; pre-switch migration failure; başarılı rollback
sonrasında final failure; rollback failure; interrupted build; 2815/2816/4096 MiB
resource sınırı ve düşük kaynakta backup/migration/switch/restart olmaması.

Şu hedefli komut **151 test / 9,809 saniye / OK** verdi:

```sh
cd /opt/sosyospark/workspace/projectsosyospark/infrastructure/deployment
python3 -B -m unittest test_completion_semantics.CompletionSemanticsTests \
  test_api_readiness test_web_readiness test_worker_readiness \
  test_approval_renewal test_bootstrap test_migration test_closeout
```

Ortak helper değişmediği için önceki 428 testlik tam suite gereksiz yere yeniden
çalıştırılmadı. Önceki sayı bu devam çalışmasının yeni ölçümü değildir.

### Gerçek disposable PostgreSQL kanıtı ve sınırı

Yerelde mevcut `postgres:16.9-alpine` image'ı ile unique container adı, localhost
üzerinde Docker'ın atadığı unique port, 384 MiB memory / 1 CPU sınırı ve tmpfs data
kullanıldı. Production container veya database kullanılmadı. Paket kurulmadı.
Canonical `packages/database/scripts/migrate.ts`, mevcut `tsx` ile temiz DB'de
başarılı çalıştı; canonical `migration-ledger.mjs` 57 kayıt okudu. Production'daki
55 kayıt iki mevcut historical gap sözleşmesiyle farklıdır; production değiştirilmedi.
Container `finally` içinde kaldırıldı; volume oluşturulmadı, tmpfs data temizlendi.

İlk ayrı SQL tanılama denemesi canonical migrator kullanmadığından 0049'daki
transaction gerektiren LOCK ifadesinde durdu. Bu controller/migration bug'ı değildir;
canonical migrator ile clean chain başarıyla geçti. Tanılama certification sayılmaz.

Pre-0057 geçişi, gerçek ledger tamper/apply/verify failure ve dört canlı
API/Worker compatibility kombinasyonu bu çalışmada tamamlanmadı. Dolayısıyla
DISPOSABLE_POSTGRESQL ve MIGRATION_LIFECYCLE genel sonucu hâlâ FAIL'dir.

### Son production salt okunur kontrolü

Current `20260914T004802Z-bed184b60265`, previous `20260913T123114Z-d08cab5df085`.
API/Worker/Web active/running; launcher ve child CWD'leri aynı current altında.
Local API live/ready, local Web, public Web ve public API ready HTTP 200.
Canonical read-only ordered migration plan: ledger 55, pending 0.
Her iki historical successful marker hâlâ eksik; repair yapılmadı.

### Açık blokörler

- Gerçek candidate → approval/request → reviewed → staging → orchestration
  happy-path ve controlled-failure disposable E2E henüz çalıştırılmadı.
- Canlı PostgreSQL migration negatif matrisi ve dört compatibility kombinasyonu eksik.
- Tüm interruption, repeated-start, request expiry ve final-result/metadata
  atomiklik matrisi tamamlanmadı.
- Unit rollback ve integrity testleri gerçek E2E yerine sayılmadı.

**RELEASE_PIPELINE_CERTIFIED=FAIL**. Bu kayıt PR veya production deploy onayı değildir.