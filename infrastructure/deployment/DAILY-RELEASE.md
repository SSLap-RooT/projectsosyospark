# Günlük release birleştirmesi — 14 Eylül 2026

Bu belge production deploy yetkisi değildir. Aşağıdaki ilk envanter tarihsel
kayıttır; güncel politika ve kurulum kaydı önceliklidir.

## Güncel karar ve kaynak doğrulaması — 14 Eylül 2026

Tek yönetici, kontrol düzlemi güncellemelerinde ikinci kişi şartı yerine açık
yönetici onayı ve kayıtlı teknik doğrulamayı onayladı:
`single-operator-recorded-verification-v1`. Zorunlu kontroller ve kabul edilen risk
`/opt/sosyospark/workspace/sosyospark-safe-release/infrastructure/deployment/SECURE-CONTROL-PLANE.md`
içindeki tek yönetici bölümündedir. Bu, bağımsız insan incelemesi iddiası değildir.
Her araç güncellemesi ayrı onay gerektirir; otomatik güncelleme yoktur.
Günlük release politikası ve interaktif `DEPLOY` onayı değiştirilmedi.

PR #13 merged; canonical main
`e7a5d41e5fc52fef6c273f993379b81dbf9f77c8` ve exact main CI `34870784564`
başarısı GitHub API üzerinden yeniden doğrulandı. Pinned HTTPS bootstrap SHA256:
`13fd6aa0c04e00371514123fbc4fbed01676c6a76d62f88aecf0ea90df22f3c0`.
PR CI `34869883332` başarısı PR'nin exact head SHA'sı ve Quality gates ile
ayrıca doğrulandı.
Eski erişim/merge/CI açıkları güncel durumu anlatmaz.

Kurulum kanıtı ve yedek için ayrılan root-private dizin:
`/root/sosyospark-control-plane-upgrade-r47cqpxn`.
Kurulum tamamlandı: launcher root:root `0755`, yukarıdaki SHA256 ile eşleşiyor.
Eski launcher aynı private dizindeki `old-launcher` dosyasında yedeklendi;
eski state metadata `before.json`, geri alma prosedürü `REVIEW.md`, nihai
doğrulama `result.json` içindedir. State parent `0700` → `0711`; bütün doğrudan
alt öğelerin metadata/izinleri değişmeden korundu. Mevcut deployment lock altında
aktif unit/pending kontrolü ve atomik launcher değişimi yapıldı.
242 izole test geçti; `--help` ve salt-okunur `status` exit 0 verdi.
Status eski attempt için son event `FAIL`, sonuç `UNKNOWN` gösterdi; bu yeni bir
deploy sonucu veya production sağlık sertifikası değildir. Aşağıdaki salt-okunur
inceleme geçmiş denemeyi güncel runtime gözleminden ayırır.
`release` çalıştırılmadı; current/previous pointer'ları değişmedi.
Kurulum incelemesi sırasında bu üç politika belgesi yereldi. Kullanıcı daha sonra
bu belgelerin commit/push edilip ayrı PR açılmasını onayladı; merge veya production
deploy yetkisi vermedi. Güncel yayın durumu Git/PR kaydından doğrulanmalıdır.
Production deploy, authenticated smoke veya canlı uçtan uca release yapılması
bu hazırlığın kapsamı dışındadır; aşağıdaki uyumluluk ve canlı doğrulama
sınırlamaları devam eder.

## Günlük kullanım: test et, onayla, yayınla

1. Özellik branch/PR'ında ilgili testler tamamlanır. UI değişikliği production'dan
   ayrılmış önizlemede yönetici tarafından görülüp kabul edilir; otomatik test
   başarısı görsel kabulün yerine geçmez.
2. PR main'e birleştirilir; yayınlanacak exact main SHA için CI/Quality gates
   başarılı olmalıdır. Teknik sonuçlar yöneticiye kısa bir özetle sunulur.
3. Yönetici aşağıdaki kurulu komutta hedef SHA'yı görür ve `DEPLOY` yazar.
   Komut main ve exact CI'ı kendisi doğrular; source/manifest, approval ve staging
   hazırlığını otomatik yapar. Elle SHA/approval dosyası hazırlamak gerekmez.
4. Detached deployment yedek, build, migration, geçiş ve sağlık/smoke kapılarını
   yürütür. Komutun başlatmış olması başarı değildir; sonuç ayrıca kontrol edilir.

```sh
sudo /usr/local/sbin/sosyospark-deploy release
# Hedefi kontrol edip interaktif terminalde DEPLOY yazın.
sudo /usr/local/sbin/sosyospark-deploy status
```

Launcher kurulumu/güncellemesi bu günlük listenin parçası değildir. Yalnız kurulu
launcher'ın kendisi değişecekse ayrı araç güncelleme onayı ve incelemesi gerekir.
CI kaynak doğrulaması production build'in yerini tutmaz. Şema/queue davranışı
değişen özelliklerde uyumluluk incelemesi gerekir; yeşil CI semantik uyumluluğu
tek başına kanıtlamaz. Oturumlu smoke girdisi geçerli olmalıdır. Belirsiz sonuç,
başlatma kaydı, sağlık hatası veya kaynak yetersizliği güvenlik kapıları kaldırılarak
geçilmez. Normal özelliklerde bu istisna incelemeleri ve kurulum tekrarlanmaz.

### Görsel önizleme: mevcut sınır

14 Eylül 2026 salt-okunur kontrolde `http://127.0.0.1:3107/` üzerinde, çalışma
dizini `/opt/sosyospark/workspace/projectsosyospark/apps/web` olan ayrı Next.js
sunucusu HTTP 200 verdi. Ancak build'in
`/opt/sosyospark/workspace/projectsosyospark/apps/web/.next/routes-manifest.json`
dosyasındaki API rewrite production API portuna (`127.0.0.1:4000`) gidiyor.
Bu eski build yeni bir özelliğin güncel önizlemesi sayılmaz; ayrı web portu
production veri/servis izolasyonu sağlamaz. Burada değiştirici işlemler denenmemelidir.
İncelenen etkin Nginx sitelerinde ayrı bir önizleme alan adı bulunmadı.

Güvenli görsel ve işlevsel kabul için tek seferlik, erişimi kısıtlı bir önizleme
ortamı eksiktir: özellik sürümüne bağlı web/API, ayrı test veritabanı, Redis/queue,
dosya depolama ve test hesapları; gerçek ödeme/e-posta gibi dış etkiler kapalı
veya sandbox olmalıdır. Canlı credential ve production veri kaynakları kullanılmaz.
Sonrasında her özellik için aynı ortam güncellenip yöneticiye önizleme bağlantısı
sunulabilir; her seferinde altyapı kurulumu gerekmez. Bu belge PR'ı önizleme
kurulumu yapmaz ve otomatik PR önizlemesi mevcutmuş gibi bir garanti vermez.

## Eski deneme ve güncel durum — salt-okunur inceleme

- Deneme: `sosyospark-deploy-20260914T004603Z-6c38d15f`.
  `/var/lib/sosyospark-deploy/logs/sosyospark-deploy-20260914T004603Z-6c38d15f.jsonl`
  kaydında atomic switch, API ve worker doğrulaması PASS; 01:12:24 UTC'de
  `validate_web` ve deployment FAIL. Sonraki rollback veya başarı kaydı yoktur.
- Ayrı `.result.json` yoktur; eski staged motorlarda `outcome.publish` bulunmaz.
  Kurulu status bu durumda tasarımı gereği UNKNOWN gösterir. Bu, deployment'ın
  hiç gerçekleşmediği anlamına gelmez: yeni release'e geçilmiştir. Geçmiş kayıt
  silinmedi, sonuç dosyası uydurulmadı ve SUCCESS yazılmadı.
- `/opt/sosyospark/current` hedefi
  `/opt/sosyospark/releases/20260914T004802Z-bed184b60265/app`;
  `/opt/sosyospark/previous` hedefi
  `/opt/sosyospark/releases/20260913T123114Z-d08cab5df085/app`.
  Current'ta `successful.json` yoktur. Controller aktif değil ve launch-pending
  dosyası yoktur; systemd'nin boş unit sonucu deployment başarısına kanıt değildir.
- API/web/worker active/running; gerçek Node süreçlerinin çalışma dizinleri current
  release ile eşleşiyor. API live/ready ve yerel web HTTP 200. Deploy'un kullandığı
  curl isteğiyle public HTTPS 200. Python varsayılan User-Agent isteği Cloudflare
  403 verdi; bu tek başına uygulama kesintisi olarak yorumlanmadı.
  Worker'ın mevcut invocation journal'ında `worker_ready` var; son 200 satırdaki
  JSON kayıtlarda level >= 50 görülmedi. Bunlar anlık gözlemlerdir, tam ürün testi değildir.
- Eski motor web startup için güncel bounded readiness beklemesini içermiyor;
  journal'daki Next.js `Ready in 3s` kaydı başlangıç yarışı ihtimaliyle uyumlu.
  Hatanın exception ayrıntısı event kaydında olmadığından kesin alt neden
  kanıtlanmış değildir. Güncel main web readiness ve atomik sonuç kaydı içerir.
- Launcher/yedek hash'leri ve root owner/mode kurulum kaydıyla yeniden eşleşti.
  GitHub API: PR #13 merged, main `e7a5d41e5fc52fef6c273f993379b81dbf9f77c8`,
  exact CI `34870784564` ve Quality gates success. 242 izole regresyon yeniden
  geçti; log `/tmp/sosyospark-daily-flow-review-tests.log`.
- İlk incelemede üç politika belgesi uncommitted idi ve açık PR yoktu. Sonraki
  kullanıcı onayı bu üç belgenin ayrı commit/push/PR işlemini kapsar. Belgelerin
  PR'a taşınması launcher'ı yeniden kurmayı gerektirmez.

Sonuç: günlük kısa arayüz kurulu ve teknik hazırlık doğrulandı. Eski başarısız
denemenin kayıt belirsizliği açıklandı; önceki başarı iddiasına dönüştürülmedi.
Yeni günlük arayüzle ilk canlı uçtan uca release, authenticated smoke ve tam
uyumluluk kabulü henüz doğrulanmadı. Sonraki açıkça onaylanan release bu kontrollerle
izlenmelidir. Bu incelemede deploy/restart/migration veya pointer değişimi yapılmadı.

## Tarihsel envanter — aşağıdaki bölümler güncel görev listesi değildir

Aşağıdaki eski kurulum/PR/CI eksikleri yukarıdaki güncel kayıtla giderilmiştir;
tarihsel bulgular korunmuştur. Günlük kullanım için yukarıdaki kısa akış geçerlidir.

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
Resource policy: 2816 MiB, load<=CPU, disk>=8 GiB, MemoryHigh1536M/Max2048M,
Node heap1280 MiB, serial build. Development süreçleri otomatik öldürülmez.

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
