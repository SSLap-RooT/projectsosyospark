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