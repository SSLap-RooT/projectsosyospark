# SosyoSpark felaket kurtarma V1

## Güncel güvenlik modeli: BitLocker lean golden recovery

Kullanıcının son kararıyla GPG/public-key ve WAITING FOR USER KEY şartı
**iptal edilmiştir**. Aşağıdaki önceki encryption bölümleri tarihsel kayıttır,
uygulanmaz. Güncel ve bağlayıcı talimat:
`/opt/sosyospark/app/infrastructure/deployment/GOLDEN-README-RESTORE.md`.

Golden bundle root-only 0700 dizinde gerçek source, DB/globals, uploads,
production env fiziksel kopyası (0600) ve host config içerir. SSH/SCP ile doğrudan
BitLocker korumalı diske taşınır; age/GPG kullanılmaz. Şifrelenmemiş normal
cloud/storage'a yüklenmez. Lean dışlamalar aynen geçerlidir. restore.sh yalnız
fresh host içindir; production machine-id ve mevcut state HARD STOP nedenidir.
Login/admin smoke, public DNS/TLS ve iş mutabakatı operatör kapanışıdır;
restore drill yapılmadan full DR COMPLETE denmez.

## Bağlayıcı golden bundle politikası — temiz kurulum

Golden bundle runtime kopyası değildir: kaynak kod + PostgreSQL + uploads +
secrets + config üzerinden temiz hostta yeniden kurulum içindir. Bu politika
aşağıdaki tarihsel V1/closeout tasarımının önüne geçer. Önceki backup dosyaları
ve checksum envanterleri değiştirilmez.

**Kesin dışlamalar:** her derinlikte node_modules, pnpm store, .next, dist,
.turbo, package manager cache, .git object database (tüm .git dizini), logs,
deploy logs, temp, eski releases ve yeniden üretilebilir generated artifactler.
Coverage, test raporları, tsbuildinfo ve tool cache'leri de dahil edilmez.
Git bundle, Docker image tar veya mevcut application runtime snapshot'ı alınmaz.
Gerçek kaynak/statik asset ve migration SQL/journal, yalnız isim benzerliğiyle
generated artifact sayılarak elenmez; çakışmalar paketlemeden önce incelenir.

**Zorunlu payload:** tüm gerçek source code; apps, packages, infrastructure;
migration SQL ve journal; tüm package.json dosyaları, pnpm-lock.yaml,
pnpm-workspace.yaml; build/runtime config ve gerekli gerçek statik assetler;
PostgreSQL dump ve globals; MinIO/user uploads ve özgün object key/metadata
eşlemesi; production env/secrets; systemd, nginx, Docker compose/config;
Node/pnpm/PostgreSQL/Redis/MinIO exact sürümleri; Docker image/tag/digest bilgisi;
güncel restore runbook, MANIFEST.json ve SHA256SUMS.

Golden layout: source/, database/, uploads/, secrets/, config/, metadata/ ve
kök runbook/manifest/checksum. GitHub erişimi source payload'ın yerine geçmez.
Checkpoint'in gerçek dosyaları .git olmadan aktarılır; commit kimliği metadata'da
tutulur. Çalışma ağacı değişiklikleri ve untracked/ignored gerçek source ayrıca
incelenir; onaylı farklar manifestte kaydedilir. Git archive export-ignore ve
submodule eksikliği dahil source üyeliği ayrıca doğrulanır. Symlink'ler körlemesine
takip edilmez; zorunlu harici hedefler ayrıca sınıflandırılır.

Eski local backup veya closeout dizini bütünüyle recursive tar'a verilmez.
Yalnız incelenmiş dosya allowlist'i kullanılır; iç içe arşivler de dışlama
politikasına tabidir. Snapshot'tan gereken DB/uploads/config seçilir; eski
runbook, log, gereksiz envanter ve duplicate payload yeni pakete taşınmaz.
Eski SHA256SUMS seçilmiş yeni layout'u doğrulamaz: yeni final manifest/checksum
seçilen her dosya için yeniden oluşturulur. İç manifest dosya yolu, boyut,
SHA-256, gerekli izin/symlink bilgisi ve snapshot/source kökenini kaydeder.
SHA256SUMS kendisini kapsamaz; manifestte döngüsel self-hash kullanılmaz.
Seçimden sonra ve stream sırasında dosya değişimi/eksik üye varsa paketleme durur.

Sürüm/tag/digest metadata'sı doğrulanır; eksik digest varsa PENDING kalır.
Image layer'ları değil registry referansları taşınır. Bu nedenle restore için
exact Node/pnpm dağıtımlarına, lockfile dependency registry'lerine ve Docker
digest'lerine erişim gerekir; bundle air-gapped dependency arşivi değildir.
Boyut küçültme zorunlu veri kaybıyla yapılmaz.

**Bağlayıcı restore sırası (yalnız yeni, izole sunucuda):**

1. Kullanıcı anahtarıyla decrypt; güvenli extract; final SHA256SUMS ve manifest
   üyelik/boyut/köken doğrulaması.
2. Source restore; secrets/config restore. Servisler kapalı tutulur; dış ödeme
   ve mail yan etkileri engellenir. Host path/izinleri kontrollü uyarlanır.
3. PostgreSQL globals, ardından DB dump restore ve veri doğrulaması.
4. MinIO config ve uploads restore; object key/metadata/size/hash doğrulaması.
5. Manifestteki exact Node/pnpm environment kurulur ve sürümler karşılaştırılır.
6. /opt/sosyospark/app konumunda pnpm install --frozen-lockfile çalıştırılır;
   lockfile değiştirilmez. Gerekli build dependency'leri atlanmaz.
7. Aynı yeni hostta pnpm build; gerekli generated artifactler yeniden üretilir.
   Mevcut deploy/build güvenlik kontrolleri korunur; otomatik migration yapılmaz.
8. Redis recovery mutabakatı ardından services; nginx/TLS kurulumu tamamlanır.
9. Health/smoke, auth, finance decrypt, uploads ve worker kontrolleri; sonra trafik.

Public key yokken durum WAITING FOR USER KEY'dir. Plaintext tar/zip veya env
kopyası oluşturulmaz; sıkıştırılmış tar stream doğrudan public-key encryption'a
verilir. Nihai secret hash'leri yalnız encrypted stream içinde tutulur. Gerçek
üyelik denetimi ve restore tatbikatı yapılmadan politika uyumu/DR COMPLETE denmez.

## Kapsam ve kanıt sınırı

Bu belge yalnız **yeni, izole Ubuntu sunucuda**, operatör onayıyla yapılacak
kurtarmayı anlatır. Çalışan production üzerinde restore/build/migration/restart
talimatı değildir. Local backup tek başına felaket kurtarma değildir.
GitHub kaynak, PostgreSQL, MinIO ve şifreli secrets farklı sunucu/hesapta
doğrulanmadan tam kurtarma güvencesi verilmez. Henüz restore tatbikatı yapılmadı.

V1 recovery kimliği: `dr-20260911T223619Z`.
Local staging: `/opt/sosyospark/backups/dr-20260911T223619Z` (root:root, 0700).
Kesin kaynak commit'i bu dizindeki `/opt/sosyospark/backups/dr-20260911T223619Z/MANIFEST.json`
içinde `git.commit` alanıdır. Belgenin kendisi checkpoint commit'ine dahildir;
kendi commit hash'ini içine yazmak yerine dış manifest referansı kullanılır.
Repository: private `SSLap-RooT/sosyospark`; dal: `rescue/frontend-rebuild`.
Bu checkpoint kaynak ağacıdır; eski çalışan binary'lerin byte-identical arşivi değildir.

## 1. OS ve runtime

Referans host Ubuntu 22.04.5 LTS, Node 22.23.2, pnpm 9.15.9;
PostgreSQL `postgres:16.9-alpine`, Redis `redis:7.4.3-alpine`,
MinIO `minio/minio:RELEASE.2025-04-22T22-12-26Z`.
Yeni hostta Docker/Compose, nginx, Python 3, rsync ve cgroup v2 gerekir.
Yeni kurulum için sürüm/digest ve güvenlik güncellemeleri ayrıca değerlendirilir;
restore esnasında major sürüm yükseltmesi yapılmaz.
Build gate en az 2816 MiB MemAvailable ve cpu/memory/io controller ister.

## 2. Kullanıcı ve erişim

Referans application user/group `sosyospark`, UID/GID 998/998.
Yeni hostta bu kimlikler boşsa aynı kimliklerle sistem hesabı oluşturulur;
çakışmada mevcut hesap ezilmez. Shell tracing kapalı, umask 077 olmalıdır.
SSH yönetimi kısıtlanır; dışarıya yalnız gerekli 22/80/443 açılır.
PostgreSQL, Redis, MinIO ve uygulama portları loopback/internal ağda kalır.

## 3. Repository ve checkpoint

Yeni hostta private repository'ye read-only erişim sağlanır; token URL'ye yazılmaz.
Repository `/opt/sosyospark/app` konumuna klonlanır. Manifestteki tam commit
checkout edilir ve `git rev-parse HEAD` ile karşılaştırılır. Güncel branch ucuna
körlemesine güvenilmez; geçmişteki şifreli backup arşivi restore kaynağı sayılmaz.
Migration SQL ve `/opt/sosyospark/app/packages/database/drizzle/meta/_journal.json`
kaynakla birlikte bulunmalıdır. Dump, secrets ve uploads Git'e eklenmez.

## 4. Backup doğrulama ve shared dizinler

Offsite'tan alınan backup önce root-only staging'e getirilir. Manifest ve
`/opt/sosyospark/backups/dr-20260911T223619Z/SHA256SUMS` ayrı güvenilir kanaldaki
hash/signature ile karşılaştırılır. SHA-256 tek başına kimlik doğrulama değildir.
`/opt/sosyospark/releases`, `/opt/sosyospark/shared` kullanıcıya uygun dar izinle;
`/opt/sosyospark/backups` root-only oluşturulur. Var olan dosya üzerine yazılmaz.

## 5. Secrets ve config önkoşulu

Servisleri başlatmadan önce şifreli offsite kasadan gerçek production ayarları
geri alınır. Kaynak aktif env `/opt/sosyospark/app/.env.local`, shared env
`/opt/sosyospark/shared/production.env` olup shared path aktif env'e symlink'tir.
Yeni hostta shell-source semantiği korunur; dosya sosyospark sahibi ve 0600 olur.
`.env.example` gerçek secrets yerine geçmez. Secret değerleri terminal/log/Git'e
yazılmaz. DB rol/database adı ve credential'ları, Redis, MinIO, session signing,
mail/Resend/SMTP, ödeme sağlayıcı secret'ları ve varsa şifreleme anahtarları gerekir.
DB içindeki sağlayıcı konfigürasyonları da hassastır; dump şifreli offsite tutulur.
TLS private key/ACME hesapları plaintext kopyalanmaz; şifreli restore veya yeni
sertifika issuance planlanır. Secrets offsite V1'de **PENDING**.

## 6. PostgreSQL başlatma

Yalnız yeni hostta boş PostgreSQL 16 instance/volume hazırlanır. Compose kaynağı
`/opt/sosyospark/app/infrastructure/docker/docker-compose.yml` ve incelenmiş
env kullanılır; tüm stack/worker birden başlatılmaz. Database adı/owner/encoding
orijinal konfigürasyondan doğrulanır. pg_dump cluster-global rollerin veya
tablespace'lerin yedeği değildir: gereken login/owner roller secrets kasasından
yeniden oluşturulur. Yeni database boş olmalı ve API/Worker kapalı kalmalıdır.

## 7. PostgreSQL restore

Dump `/opt/sosyospark/backups/dr-20260911T223619Z/postgresql.dump` custom format'tır.
Önce PostgreSQL 16 `pg_restore --list` ile envanter incelenir. Yalnız doğrulanmış
yeni database üzerinde `pg_restore --exit-on-error --single-transaction` kullanılır;
owner rolleri hazır değilse açık operatör kararıyla `--no-owner --no-acl` seçilip
grant'ler ayrıca uygulanır. `--clean` veya production bağlantısı kullanılmaz.
Credential komut satırına yazılmaz; güvenli env/pgpass veya container env kullanılır.
Tablo/constraint/index/sequence ve row-count sanity doğrulanır. Restore exit 0
olmadan startup yapılmaz. Mevcut V1'de yalnız TOC doğrulandı; gerçek restore yoktur.

## 8. Migration status

`drizzle.__drizzle_migrations` restore edilmiş olmalıdır. 0055 SQL SHA-256:
`bc79d5e78e1efeafb5f772d64bbe827a528f8d2e49271b323afd7f571be39316`.
Hash'in migration tablosunda applied olduğu ve tüm journal/hash geçmişinin
checkpoint ile tutarlı olduğu read-only kontrol edilir. 0055 tekrar uygulanmaz;
bilinmeyen/pending migration varsa otomatik `db:migrate` yerine HARD STOP yapılır.

## 9. MinIO restore

Yeni MinIO aynı sürümle, boş volume ve private bucket ile hazırlanır.
V1 bucket `sosyospark`, versioning disabled; 310 object, 12462350 byte.
Local payload konumu `/opt/sosyospark/backups/dr-20260911T223619Z/minio`.
Object dosya adları SHA-256 tabanlıdır; özgün bucket/key, ContentType,
CacheControl, metadata ve payload SHA-256 eşlemesi bu dizindeki
`object-map.private.json` içindedir. Bu private index kullanıcı/object kimlikleri
içerebilir: loglanmaz, Git'e girmez ve payload ile şifreli offsite saklanır.
Her payload hash/size doğrulanır; S3 PutObject ile yalnız yeni hedefe özgün
bucket/key ve metadata kullanılarak yüklenir. Hash isimlerini object key sanarak
`mc mirror` çalıştırılmaz. Hedefte LIST ve GET hash doğrulaması yapılır.
ACL/policy/IAM/lifecycle ayrıca incelenir; V1 bunların tam export'u değildir.
Canlı volume tar kopyası consistent backup sayılmaz. DB dump ve object backup
atomik ortak snapshot değildir; DB media referansları ile objects uzlaştırılır.

## 10. Redis ve background jobs

Redis 7.4.3 yeni instance secrets ile başlatılır. Session authoritative kaynak
PostgreSQL'dir; ancak BullMQ pending/delayed işler Redis'te olabilir. V1 Redis
backup içermiyor. Ödeme/auction/reminder işleri PostgreSQL ile idempotency ve
mutabakat denetiminden geçmeden Worker açılmaz. Kayıp job'ların tekrar üretimi
ayrı operatör planı gerektirir; finansal işlemler körlemesine replay edilmez.

## 11. Dependencies

Yeni hostta pnpm 9.15.9 ve frozen lock kullanılır; npm/yarn veya lock güncellemesi
yoktur. Build launcher offline store bekler. Store yeni hostta yoksa önce izole
provisioning adımında lock'a bağlı `pnpm fetch` değerlendirilir; network fetch
ve native bağımlılık doğrulaması onaysız otomatik fallback değildir.
Çalışan production node_modules kopyalanmaz; lifecycle script'leri topluca açılmaz.

## 12. Immutable release build

Yalnız yeni hostta, kaynak freeze sonrası
`/opt/sosyospark/app/infrastructure/scripts/prepare-release.sh` sosyospark olarak
`bash` ile `--execute` çağrılır. Dönen yeni absolute release path'i kaydedilir.
`/opt/sosyospark/app/infrastructure/scripts/build-release.sh` bu yeni path ve
`--execute` ile kaynak limitleri altında çalıştırılır. Script'ler 0644 olabilir;
`bash` üzerinden çağırmak gerekir. Current/previous hedefi üzerinde build yapılmaz.
Config/contracts/database/UI/API/Worker/Web build ve full seal inventory doğrulanır.
Başarısız release tekrar kullanılmaz. Yeni kaynak ile restored DB uyumu ayrıca
test edilir; kaynak checkpoint eski runtime byte-equivalence garantisi değildir.

## 13. Systemd ve pointer kurulumu

Host config yedeği `/opt/sosyospark/backups/dr-20260911T223619Z/system-config`.
Üç service ve `/etc/systemd/system/sosyospark-*.service.d/20-release.conf`
drop-in'leri yeni hosta inceleyerek kurulur. WorkingDirectory/ExecStart immutable
current ve shared env wrapper kullanmalıdır. Yeni hostun ilk doğrulanmış release'i
current olarak atanır; previous yalnız gerçekten doğrulanmış aday olmalıdır.
Eski hostun mutlak release path'leri körlemesine kurulmaz. İlk kurulumda gerçek
rollback adayı bulunmayabilir. Daemon-reload yalnız yeni hostta bu aşamada yapılır.
Eski first-deploy approval veya smoke token yeniden kullanılmaz.

## 14. Nginx ve TLS

`/etc/nginx/sites-available/sosyospark.conf` ve enabled symlink yeni hostta
incelenerek kurulur. Domain `sosyospark.com`/`www.sosyospark.com`, upstream API
127.0.0.1:4000, Web 127.0.0.1:3000. TLS sertifikası yeni hostta restore/yenilenir;
eksik key dosyasıyla nginx açılmaz. DNS cutover öncesi nginx config test edilir.
UFW 22/80/443, private dependency portları, certbot timer ve sertifika yenileme
kontrol edilir. Config kopyalamak TLS private-key yedeği değildir.

## 15. Startup sırası

PostgreSQL -> Redis -> MinIO health ve veri doğrulaması -> API ->
job mutabakatından sonra Worker -> Web -> nginx/public traffic.
Dependency compose'un minio-init servisi mutation yapar; yalnız yeni boş hedefte
gerektiğinde operatörce çalıştırılır. Eski production asla bu akışa bağlanmaz.

## 16. Health ve runtime kimlikleri

Üç servis active/running; PID/start/invocation ve resolved cwd beklenen release'e
ait olmalıdır. Worker HTTP sunmaz: invocation-scoped readiness ve crash-loop
kontrol edilir. `/opt/sosyospark/app/infrastructure/scripts/health-worker.sh`
BullMQ metadata yazabilir; salt-okunur doğrulama için kullanılmaz.
API ve Web unauthenticated health, dependency erişimi ve seal kontrol edilir.

## 17. Public HTTPS

DNS/IP, certificate chain, hostname, HTTPS cevapları ve reverse proxy route'ları
yeni hedefte doğrulanır. Trafik ancak testlerden sonra yönlendirilir. Erişim testi
tek başına finans/queue doğruluğunu kanıtlamaz.

## 18. Admin/login smoke

İzole restore ortamında yetkili test hesabıyla login/admin smoke yapılır. Login ve
authenticated GET session timestamp değiştirebilir: read-only preflight değildir.
Gerçek kullanıcı parolası/session token'ı dokümana veya loga yazılmaz. Mail/ödeme
gibi dış yan etkiler test ortamında kapalı/sandbox olmalıdır.

## 19. Kurtarma kabulü ve rollback

Hash/inventory, migration, kritik tablo/row-count, object referansları, finans
ledger dengeleri, queue/idempotency, login ve HTTPS birlikte doğrulanır.
Başarısız restore'da çalışan eski hosta dokunulmaz; yeni hedef izole tutulur.
Schema uyumu kanıtlanmadan pointer rollback DB rollback sayılmaz. Restore
tatbikatı süresi, RPO/RTO, kayıp job/obje ve operatör onayı kaydedilir.

## Eksik offsite işler

- PostgreSQL dump ve MinIO payload/index şifrelenip ayrı sunucu/hesaba taşınmalı.
- Production secrets ve gerekli anahtarlar şifreli offsite kasaya konulmalı;
  kurtarma anahtarı aynı sunucuda tek kopya olmamalı.
- Config/manifest/hash listesi offsite set'e dahil edilmeli; retention ve restore
  tatbikatı kurulmalı. Sunucu kaybına dayanıklılık ancak bundan sonra kanıtlanabilir.
- Redis job recovery, MinIO policy/IAM ve DB cluster-global roller ayrıca kapatılmalı.

## Offsite closeout — 11 Eylül 2026

Bu bölüm önceki V1 eksik listesinin güncel durumudur. Orijinal
`/opt/sosyospark/backups/dr-20260911T223619Z` değiştirilmemiştir.
Ek secure staging: `/opt/sosyospark/backups/dr-offsite-20260911T230100Z`.
Bu dizin root-only'dir; globals SQL rol parola hash'leri içerebilir. Dizin veya
SQL plaintext olarak indirilmez, Git'e eklenmez. Orijinal veri snapshot'ı ile
bu ek metadata farklı zamanlarda alınmıştır; atomik ortak snapshot değildir.

### Şifreleme önkoşulu ve paket düzeni

Durum **WAITING FOR USER KEY**. age bulunmadı; GPG 2.2.27 ve OpenSSL 3.0.2 var.
Kullanıcı onaylı encryption public key henüz verilmedi. Private key yalnız
kullanıcının güvenli bilgisayarında oluşturulmalı ve orada tutulmalıdır.
GPG encryption-capable public key ve fingerprint ayrı güvenilir kanaldan
doğrulanmalıdır; sunucuda private key veya encryption parolası üretilmez.
OpenSSL symmetric fallback otomatik uygulanmaz.

Anahtar sağlandıktan sonra ayrı onaylı paketleme adımında tar stream doğrudan
GPG public-key encryption stdin'ine bağlanır. Plaintext tar/zip oluşturulmaz;
shell tracing kapalı ve umask 077 olmalıdır. Çıktı exclusive-create ile açılır,
pipeline'ın iki exit code'u kontrol edilir; başarısız/partial çıktı COMPLETE
sayılmaz ve mevcut dosya üzerine yazılmaz. Env kaynakları paketleme sırasında
tekrar doğrulanır; içerikleri veya hash'leri açık raporda gösterilmez.

Önceki `local-dr/` ve `closeout/` toplu paketleme tasarımı iptal edilmiştir.
Yukarıdaki golden bundle allowlist/layout politikası uygulanır. Globals,
gerekli MinIO export/envanteri ve güncel runbook seçilir; `secrets/production.env` aktif
`/opt/sosyospark/app/.env.local` dosyasının doğrudan stream edilen içeriğini taşır.
Shared symlink ayrıca kaydedilir; ikinci plaintext env kopyası oluşturulmaz.
Paket kökündeki MANIFEST.json ve SHA256SUMS, env dahil tüm payload dosyalarının
üyelik/boyut/hash bilgisini içermeli; secret hash'leri yalnız encrypted stream
içinde oluşturulmalıdır. SHA256SUMS kendisini kapsamaz. İç manifest plaintext
staging'e secret hash'i yazmamalıdır. Yerel closeout MANIFEST.json yalnız tasarımdır,
nihai encrypted paket manifesti yerine geçmez.

Planlanan, **henüz mevcut olmayan** encrypted çıktı:
`/opt/sosyospark/backups/dr-offsite-20260911T230100Z/sosyospark-dr-v1.tar.gpg`.
Başarılı encryption sonrasında bytes/SHA-256 ayrı kayıt altına alınır. Yalnız bu
encrypted dosya kullanıcı tarafından Windows'a SCP/SFTP ile indirilir; private
key sunucuya gönderilmez. İndirme sonrası Windows SHA-256 değeri bağımsız
karşılaştırılmadan offsite COMPLETE denmez.

### Redis/BullMQ kararı

CONFIG GET ve INFO persistence ile AOF açık, appendfsync everysec, RDB otomatik
save eşikleri `3600 1 300 100 60 10000` doğrulandı. Canlı çok parçalı AOF'nin
atomik snapshot garantisi olmadığından persistent dosya kopyası alınmadı;
SAVE/BGSAVE veya mutation çalıştırılmadı. Mevcut tamamlanmış RDB eski bir anı
temsil eder; DB snapshot'ı ile tutarlı güncel job-state yedeği sayılmaz.

İncelenen auction queue wait/active/paused/delayed/prioritized/failed/completed/
repeat sayaçları sıfırdır; bu yalnız gözlem anıdır. API rate-limit sayaçlarını
Redis'te tutar; authoritative session, finans ve domain state PostgreSQL'dedir.
Worker auction kapanış/payment deadline işlerini ve event reminders'ı 60 saniyede
bir DB'den değerlendirir. Bu kaynaklar çalışan release ile karşılaştırılmıştır.

V1 için **Redis yedeği zorunlu tutulmadan boş Redis ile kontrollü recovery**
planlanmıştır; sıfır job-state kaybı garantisi değildir. Retry/gecikme/iş geçmişi,
lock/dedup metadata ve rate-limit sayaçları kaybolur. Restore anında henüz uygun
zaman aralığındaki event reminders yeniden değerlendirilir; süresi geçmiş
hatırlatmalar otomatik yeniden oluşturulmaz. DB notifications dedupe kayıtları
korunur. Worker başlamadan önce auction/payment state ve kaçırılan hatırlatmalar
operatörce mutabık hale getirilmeli, idempotency ve dış yan etkiler kontrol
edilmelidir. Sıfır job kaybı istenirse ayrı atomik snapshot/quiesce işi gerekir.

### MinIO ve secrets

Bucket GET exportu secure staging'dedir: bucket policy, lifecycle, CORS ve
bucket encryption tanımı yok; versioning kapalı, notifications boş. Anonymous
erişim açılmaz. Application GetObject/PutObject/DeleteObject kullanır ve mevcut
credential'ları MinIO root kimliğiyle eşleşir. Diskte ek user/service-account/
policy/group dizin girdisi görülmedi; bu admin API exportu yerine geçmez.
Tam IAM/server-config export **PENDING**; mc kurulmadı, durmuş init container
başlatılmadı. Yeni hostta root kimliği encrypted env'den kurulur; ek IAM gereksinimi
doğrulanmadan tam IAM recovery iddia edilmez. Least-privilege credential geçişi
ayrı güvenlik görevidir.

Env source DB/Redis/MinIO, session, Resend ve iyzico credential alanlarını içerir.
SMTP için ayrı credential kaynağı saptanmadı. DB'deki provider encrypted config
dump içindedir. **FINANCE_ENCRYPTION_KEY env/API process environment içinde yok**;
mevcut kod fallback kullanır. Değeri raporlanmaz. Restore'da rastgele yeni anahtar
atanması eski encrypted kayıtları okunamaz hale getirebilir. Aynı checkpoint ile
decrypt uyumu test edilmeli; gerçek anahtara geçiş ve re-encryption ayrı kontrollü
güvenlik görevi olmalıdır. Bu görevde key veya env değiştirilmedi.

### TLS ve kesin restore sırası

Certbot renewal nginx authenticator kullanıyor; DNS credential referansı yok.
TLS private key pakete dahil edilmez. Yeni hostta domain kontrolü, DNS A/AAAA,
80/443 erişimi sağlanıp ACME/nginx ile yeni sertifika issue edilir. DNS-01'e
geçilirse provider API credential yalnız encrypted secret set'e dahil edilmelidir.

Yalnız izole **yeni hostta**, dış mail/ödeme yan etkileri kapalıyken. Aşağıdaki
eski sıra tarihsel ayrıntıdır; uygulanacak sıra belgenin başındaki golden bundle
sırasıdır (source ve secrets/config, PostgreSQL'den önce restore edilir):

1. Encrypted dosyanın dış SHA-256 değerini güvenilir kayıtla karşılaştır; kullanıcı
   private key'i ile decrypt et. Decryption integrity/exit başarısızsa dur.
2. Root-only izole hedefte traversal/absolute path/symlink güvenliğini denetleyerek
   extract et; seçilmiş golden payload için yeni final SHA256SUMS'u doğrula.
3. Manifest üyelik/boyut/hash listesini, source commit'i ve eksik/fazla dosyaları
   doğrula. Hash tek başına kaynak kimliği doğrulaması değildir.
4. Boş PostgreSQL 16 cluster'ı uygulamalardan izole kur; globals SQL'yi root-only
   incele ve uygula. Bootstrap rol çakışmasını önceden çöz; hataları körlemesine
   yok sayma. Tablespace path'leri yeni hosta göre kontrollü eşlenmelidir.
5. PostgreSQL custom dump'ı doğru owner/roles ile restore et; migration 0055,
   kritik tablolar, finans dengeleri ve extension gereksinimlerini doğrula.
6. İzole MinIO'yu gerekli bootstrap secret'ları yalnız bellekte kullanarak kur;
   private bucket/config ve private object map'teki özgün key/metadata ile
   payload'ları restore et, her object size/hash kontrolünü yap.
7. Secrets/env'i nihai dar izinli konumuna yerleştir, shared symlink'i doğrula.
   Önceki DB/MinIO bootstrap adımları gereken secret'ları bu encrypted set'ten
   kullanır; secret'lar komut argümanına veya loga konulmaz.
8. System config'i yeni hosta uyarlayarak kur; Redis recovery mutabakatını tamamla.
9. Kaynak checkpoint'ten yeni application release'i yalnız yeni hostta hazırla;
   dependency/schema/seal kontrollerini geç. Production kaynak hosta bağlanma.
10. DB/Redis/MinIO ardından API, mutabakat sonrası Worker ve Web servislerini aç;
    nginx/ACME issuance ve TLS testini yap.
11. Health/smoke, auth/session, finance/provider decrypt, object ve queue
    kontrollerini geç; ancak sonra trafik aç. Restore drill/RPO/RTO kaydet.

Public key temini paketleme blokajını kaldırır; tek başına full DR tamamlamaz.
Encryption, kullanıcı offsite indirme/hash kontrolü, IAM eksikliğinin kapatılması
ve izole restore tatbikatı tamamlanmadan full DR **INCOMPLETE** kalır.
