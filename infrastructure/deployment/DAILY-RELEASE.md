# Günlük release birleştirmesi — 14 Eylül 2026

Production kurulumu veya deploy yetkisi değildir. Kurulu launcher değiştirilmedi.

## Kaynak envanteri

İlk envanterde varsayılan SSH publickey hatası, anonim Actions API 404 verdi.
Sonraki SSH incelemesinde canonical `SSLap-RooT/projectsosyospark` HEAD/main
`ddd2a48af2dfa2a219fa02e5caf8590d0f7f67c4` olarak doğrudan doğrulandı;
explicit mevcut anahtarla gerçek source fetch ve 1157 dosya doğrulaması geçti.
14 Eylül 2026'da kullanıcı tarafından sağlanan API credential ile aynı SHA için
CI push/main run `34846681003` ve `Quality gates` başarıyla doğrulandı.
Eski repository adı yalnız historical doküman/backup'ta;
runtime remote canonical. Kurulu launcher remote/fetch tanımlamıyor ve değiştirilmedi.
`6107ba2` branch bütünü taşınmadı; atomik sonuç/gözlem fikri mevcut outcome içinde
korundu, ikinci attempt motoru yazılmadı. Worker `9ea35b5` exact diff karşılaştırıldı.

| Capability                    | Yerel main         | Başka çalışma                  | Kurulu control-plane | Test/CI                 | İşlem                    |
| ----------------------------- | ------------------ | ------------------------------ | -------------------- | ----------------------- | ------------------------ |
| API retry/deadline            | Var                | —                              | Staged motor         | Regresyon; CI'a eklendi | KEEP                     |
| Web startup/ConnectionRefused | Var PR #11/#12     | —                              | Staged motor         | Regresyon               | KEEP                     |
| Worker initial PID=0          | Eksik              | 9ea35b5                        | Staged motor         | Regresyon               | PORT MINIMAL DIFF        |
| Detached                      | Var                | —                              | Var                  | Regresyon               | KEEP, girişe bağla       |
| Lock                          | Var                | —                              | Var                  | Regresyon               | KEEP                     |
| Immutable staging             | Var                | —                              | Var                  | Regresyon               | KEEP                     |
| Manifest/tree/fingerprint     | Var                | —                              | Var                  | Regresyon               | KEEP                     |
| Approval                      | Independent review | Yeni açık kullanıcı politikası | Eski model           | Regresyon               | Makine kanıtını reuse et |
| Migration ledger              | Var                | —                              | Staged motor         | Regresyon               | KEEP                     |
| Backup                        | Var                | —                              | Staged motor         | Workflow fixture        | KEEP                     |
| Rollback                      | Var                | 6107ba2 sonuç ekleri           | Staged motor         | Regresyon               | KEEP                     |
| Runtime identity              | Servis kontrolleri | Ortak son gözlem               | Staged motor         | Regresyon               | Workflow'a bağla         |
| Final result                  | Eksik              | 6107ba2/outcome                | Yok                  | Regresyon               | Atomik sonuç             |
| Heartbeat                     | Eksik              | Çalışma ağacı                  | Yok                  | Regresyon               | 15 saniye KEEP           |
| Deployment Python CI          | Eksik              | Çalışma ağacı                  | Uygulanamaz          | Yeni workflow adımı     | Ekle                     |

## Politika ve implementation

Kullanıcının açık kararı: canonical GitHub main + exact SHA başarılı CI + yetkili
operatörün DEPLOY onayı. Candidate deployment koduna da güven devridir.
`authorization_policy=canonical-main-exact-ci-operator-v1` independent human review
iddiası değildir. Commit/tree/files/fingerprint doğrulamaları korunur; eski
compatibility boolean veya 0055 hash'i yeni generic onaya kopyalanmaz.

Bootstrap gerçek release/status girişlerini içerir. Main bir kez pinlenir; en yeni
exact-SHA main push ci.yml run'ı ve Quality gates işi başarılı olmalıdır. Fresh
unprivileged bare Git fetch pinned SHA'yı alır; candidate kodu doğrulamadan çalışmaz.
Manifest otomatik üretilir; mevcut immutable stage/controlled/detached kullanılır.

### Non-mutating HOST preflight

`--candidate PATH --commit EXACT_SHA --preflight-only` ayrı bir provenance yoludur;
`DEPLOY` authorization veya önceden mevcut matching `approval.json` istemez.
Canonical main/CI fresh doğrulanır; canonical SSH source export'u ile candidate'ın
tam manifest/tree/fingerprint/bytes/modları eşleştirilir. Root-owned immutable
candidate zorunludur; mutable checkout veya ek dosyalar reddedilir. Ayrı disposable
`provenance.json` yalnız host-preflight scope'u taşır ve release için kullanılamaz.
Host readiness kontrolleri ve read-only deployment lock korunur. Ayrıntılar:
`SECURE-CONTROL-PLANE.md`, “HOST preflight / release authorization ayrımı”.

Bu ayrım mevcut `release_command()` politikasını değiştirmez: exact-main, canonical
CI ve gerçek interaktif `DEPLOY` onayı zorunludur. Önceden mevcut bağımsız reviewed
exact approval günlük canonical release politikasının parçası değildir; yeni
governance şartı eklenmemiştir. Legacy `--start` ve approval renewal şartları aynen
kalır. Preflight sonucundan otomatik release/approval üretimi yapılmaz.

Source credential: mevcut `/opt/sosyospark/.ssh/sosyospark-projectsosyospark-github`,
owner sosyospark, mode 0600; fingerprint `SHA256:tiQ5imEjvxlgTLedVp5Lw1H/t+Kll/GAZc7sJRRm6tI`.
Varsayılan SSH identity listesi bu özel dosya adını seçmediği için önceki erişim
başarısızdı. Fetch sosyospark OS user ile canonical SSH URL'yi kullanır:
explicit key, `-F /dev/null`, IdentitiesOnly, IdentityAgent=none, strict host checking;
mevcut `/opt/sosyospark/.ssh/known_hosts` kullanılır, host kaydı değiştirilmez.
Git system/global config, template/hooks ve ambient environment devre dışıdır;
runuser sonrasında environment tekrar temizlenir. Development checkout kullanılmaz.

API credential ayrı: root:root 0600 `/var/lib/sosyospark-deploy/github-token`;
canonical repository için Contents read (main ref) ve Actions read (run/jobs),
örneğin repository-scoped fine-grained PAT veya GitHub App installation token.
İlk credential engeli giderildi: kullanıcı token sağladı; root:root 0600 ve
canonical main ref/Actions run/jobs erişimi doğrulandı. Token değeri gösterilmedi,
yeni credential oluşturulmadı. API token Git child'a
aktarılmaz. Write yetkisi UNKNOWN; push denenmedi ve release için gerekmez.
Preparation lock ile korunur. Launch acknowledgment penceresinde launch-pending
kaydı ikinci hazırlamayı engeller; ani ölümde unit/result incelenmeden silinmez.

## Sonuç ve görünürlük

ATTEMPT STARTED başarı değildir; system-manager transient service SSH'den bağımsız.
Uzun phase'ler 15 saniyede RUNNING/elapsed üretir. Status persistent sonuç, son phase
ve ayrı salt-okunur runtime gözlemini gösterir. Raw build/secrets yayınlanmaz.
Sonuç SUCCESS/FAIL, ilk hata phase/reason, migration YES/NO/UNKNOWN ve verified,
cutover, rollback, current/API/Worker/Web içerir. Expected runtime başarı öncesi
kontrol edilir. Controller FAIL healthy runtime nedeniyle SUCCESS yapılmaz.
SIGKILL/I/O sonrası RUNNING+ölmüş unit status'ta UNKNOWN; DB sonucu tahmin edilmez.
Retry mevcut migration.plan ledger kontrolünü kullanır; blind re-apply yoktur.

## CI ve artifact

Yerel canonical workflow: frozen install, format, lint, typecheck, unit, production
validation build; disposable PostgreSQL16/Redis7/MinIO; migration apply ve API
integration. Deployment Python testleri mevcut izole namespace/chroot runner'a
bağlandı; bootstrap ve approval-renewal testleri de aynı CI adımında çalışır.
Yukarıdaki GitHub başarısı yalnız `ddd2a48` exact main içindir; yerel günlük release
branch'inin CI kanıtı değildir. Yeni workflow henüz GitHub'da çalıştırılmadı.
CI artifact yayınlamıyor. Next standalone değil; API_INTERNAL_URL rewrite build'de
üretiliyor. API/Worker tsc dist, ortak config/contracts/database/ui ve pnpm workspace
layout gerekiyor. API @node-rs/argon2 native dependency içeriyor. Web production
build release env'ini, CI test env'ini kullanıyor. Validation build deploy edilmez.
Source-build backend korundu; CI quality gates production'da yeniden kurulmadı.
Resource policy: 2816 MiB, load<=CPU, disk>=8 GiB, MemoryHigh1792M/Max2048M,
Node heap1024 MiB, serial build. Development süreçleri otomatik öldürülmez.
Runtime/build kaynak kontrolü geçici CPU yükünü 15 saniye aralıkla en fazla 180
saniye bekler; RAM/cgroup ihlalleri hemen durdurur. İlk bootstrap kontrolü değişmez.
Başarılı deploy sonunda aynı kilit altında en yeni iki başarılı sürüm ve ayrıca
current/previous/baseline ile çalışan süreçlerin kullandığı sürümler korunur;
yalnız bunların dışındaki kanıtlı başarılı sürümler temizlenir. Başarısız/belirsiz
denemeler, veritabanı yedekleri ve kullanıcı dosyaları otomatik silinmez.

## Gerçek açıklar

1. Source SSH read/fetch ve exact-main CI API erişimi PASS; credential engeli yok.
   Push yetkisi ayrı ve UNKNOWN; push denenmedi.
2. PR/CI/main merge ve ayrı launcher kurulumu yapılmadı. Kurulu komut eski arayüz.
3. Authenticated smoke mevcut session girdisine bağlı; geçerliliği production
   request ile sınanmadı. Readiness/public ingress/auth smoke ayrıdır.
4. Mevcut sequential API/Worker restart korundu. Generation-stop/drain protokolü
   eklenmedi; queue/schema semantic compatibility otomatik kanıtlanmış sayılmaz.
   Eski production-gate schema compatibility alanı ve rollout recovery ayrıca
   incelenmeli; bu garanti tamamlanmadı.
5. Credential/fetch/stage/start bütününün canlı happy-path entegrasyonu yapılmadı.
   Birleşik hazırlama testi gerçek manifest/commit doğrulama, approval yayınlama ve
   staging'i disposable fixture içinde çalıştırır; GitHub/fetch/lock/systemd/launch
   sınırları mock'tur. Başarı, stale policy, busy, pending ve launch timeout kapsanır.
   Bu test canlı uçtan uca certification değildir. Launch-pending crash recovery
   otomatik değildir; belirsiz durumda fail-closed durur.

## Doğrulama

İzole namespace/chroot runner host /opt, /run, /root, credential ve ağ erişimini
kapatır. Migration SQL, scripts ve fixture kullanıcı yalnız sandbox'a kopyalanır.
Log: `/tmp/sosyospark-release-regression.log`.
SSH fix doğrulaması: 241 izole test geçti; log `/tmp/sosyospark-ssh-regression.log`.
Gerçek canonical ls-remote ve source helper fetch yalnız disposable `/tmp` alanında
çalıştırıldı; candidate kodu çalıştırılmadı, geçici source silindi, deploy yapılmadı.
Token sonrası aynı SHA için disposable fetch ve 1157 dosyanın tree/hash doğrulaması
yeniden geçti. Canonical main yeni policy adapter'ını taşımıyor; kurulu launcher
günlük arayüzü taşımıyor. Yerel `2ba342d` için exact-main CI run bulunmadı.
Erişim hazır olması deployment hazır veya tamamlandı anlamına gelmez.
Token sonrası yerel doğrulama: 242 izole test PASS (birleşik hazırlama testindeki
beş senaryo dahil); log `/tmp/sosyospark-ci-token-regression.log`.
Python AST, diff whitespace ve değişen Markdown/YAML format kontrolü PASS.

Gelecek normal akış (engeller giderildikten sonra):

```text
FEATURE → PR → GITHUB CI → MERGE MAIN
→ sudo sosyospark-deploy release → DEPLOY onayı
→ detached deploy → sudo sosyospark-deploy status → SUCCESS / açık FAIL
```
