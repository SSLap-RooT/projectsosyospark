# Güvenli deployment kontrol düzlemi

Bu belge kurulum/deploy yetkisi değildir. Kaynak geliştirme task'ında aşağıdaki
production komutları **çalıştırılmaz**. Canonical tek privileged giriş:
`/usr/local/sbin/sosyospark-deploy`. Mutable repo installer'ı root çalıştırılmaz.

## Güven modeli

`bootstrap.py` bağımsız reviewed install artifact'ıdır; repo kopyasının root ile
çalıştırılması desteklenmez. Root bootstrap/state için bütün ancestor'lar
root-owned ve group/other write kapalı olmalıdır; ACL write yetkileri de kurulum
review'inde denetlenmelidir (`getfacl -p`). POSIX ACL effective write mask'i mode
group-write bitinde görünür; bootstrap bu biti de reddeder.

- Kurulu bootstrap yalnız Python standart kütüphanesini, `-I` isolated modunda kullanır.
- Bootstrap `PATH=/usr/local/bin:/usr/bin:/bin` olarak dar tutulur; `/usr/sbin`
  eklenmez. Deployment prerequisite eşlemesi `deploy.EXECUTABLES` içinde sabittir:
  `runuser=/usr/sbin/runuser`, `node=/usr/local/bin/node`,
  `pnpm=/usr/local/bin/pnpm`; `rsync`, `systemd-run`, `docker`, `bash` için `/usr/bin`.
  Kontrol doğrudan bu yolların dosya ve executable olmasını ister; ambient `PATH`
  araması veya alternatif binary fallback'i yoktur. Migration, prerequisite ve
  ortak deployment/baseline kullanıcı değiştirme çağrıları absolute `runuser`
  kullanır; alt shell `/usr/bin/bash`, Python `/usr/bin/python3` ile seçilir.
  Bu, tüm host executable'ları için yeni bir bütünlük doğrulaması değildir;
  canonical host kurulumunun güvenilirliği mevcut operasyonel önkoşuldur.
- `/var/lib/sosyospark-deploy/approval.json` release authorization için root:root
  0600 trust anchor'dır; HOST preflight bu dosyayı okumaz veya yazmaz.
  Parent root:root 0711: listeleme/yazma yok; unprivileged build/DB yardımcılarına
  yalnız bilinen staging yollarına traversal sağlar. `logs` 0700, `staging` 0755.
- Approval tam dosya SHA256 manifest'i, Git commit nesnesi ve yeniden oluşturulan
  Git tree kimliği, source/tooling fingerprint'leri, canonical candidate/root,
  kapsam, eylemler, en fazla 24 saat expiry ve compatibility/smoke kararını bağlar.
- Git SHA1 yalnız Git kimlik uyumluluğu içindir; byte trust anchor SHA256 manifest'tir.
- Candidate'ta Git/Python/shell/Node çalıştırılmaz. Dosyalar kökten başlayan
  `openat`/`O_NOFOLLOW` zinciriyle veri olarak okunur. Symlink, hardlink, özel dosya,
  traversal ve approved hash dışı bytes reddedilir. Untracked bytes kopyalanmaz.
- Tam onaylı source root-owned unique staging'e kopyalanır; yeniden hash/tree
  doğrulamasından sonra yalnız staged adapter çalışır. Mutable candidate bir daha
  execution/build kaynağı olmaz. Candidate değişikliği staged bytes'ı değiştirmez.
- `auth-runtime-review.json` PROTECTED_RUNTIME_MATERIAL olarak aynı approved
  manifest'e bağlıdır. `credential-diagnostic.mjs` normal source'tur. Runtime
  wrapper/Node kontrolleri uygulama kullanıcısıyla çalışır; root runtime JS import etmez.
- Adapter existing immutable preflight, fingerprint, seal, snapshot/race, migration
  verify ve rollback state machine'i kullanır. İlk-release fallback kapalıdır.
  Build source staged copy'dir; production rollback DB/schema rollback yapmaz.
- Preflight bootstrap staging/log/state hazırlığı yapabilir; deploy preflight'i
  servis/pointer/DB mutasyonu yapmaz. Approval ve smoke input private kalır.
- Eski mutable launcher her kullanıcı için exit 1 verir. Bu guard, kötü niyetli
  değiştirilmiş script'i sudo ile çalıştırmayı güvenli yapmaz: eski komut ve varsa
  sudoers yetkisi operasyonel olarak tamamen emekli edilmelidir.

## HOST preflight / release authorization ayrımı

Eski launcher `main()` içinde hem `--start` hem `--preflight-only` için
`approval()` çağırıyordu. `validate_approval()` aynı kayıtta manifest/commit
kimliği ve deployment authorization doğruluyordu. `controlled.check()` ayrıca
`--start` approval'ını ve güncel approval eşitliğini zorunlu tutuyordu;
`FirstProduction.immutable_preflight()` de aynı callback'i kullanıyordu. Böylece
non-mutating readiness, eski commit'e ait release approval yüzünden host gövdesine
girmeden engelleniyordu. Bu, alternatif komutla çözülebilen bir sözdizimi sorunu
değildi. Manifest/tree tutarlılığı tek başına canonical provenance değildir;
approval çağrısını koşulsuz atlamak güvenli değildir.

Yeni `bootstrap.preflight_command()` yalnız kurulu root-controlled girişten çağrılır:

1. İstenen exact SHA, GitHub canonical repository'nin güncel main SHA'sı olmalıdır.
   Mevcut `verify_ci()` ile exact-main push `ci.yml` ve `Quality gates` başarısı
   doğrulanır; API/credential/CI hatasında offline veya eski approval fallback'i yoktur.
2. Mevcut explicit SSH/fresh unprivileged bare-fetch yolu canonical SHA'yı veri
   olarak alır. Tam SHA256 manifest, commit nesnesi, Git tree ve source/tooling
   fingerprint'leri istenen candidate bytes ile karşılaştırılır. Candidate Git
   checkout'u çalıştırılmaz; root-owned, symlink/hardlink/special-file içermeyen,
   group/other-write kapalı exact inventory ve dosya modları zorunludur. `.git`,
   ekstra dosya veya mutable development checkout kabul edilmez.
3. Root-controlled disposable staging içinde **`provenance.json`** oluşturulur:
   scope `canonical-main-host-preflight-v1`, actions yalnız `--preflight-only`,
   expiry en fazla bir saat. Operator/compatibility/release authorization alanları
   reddedilir. Bu kayıt bir release approval değildir. `approval.json`, history ve
   launch-pending değiştirilmez. Staging sonrası main/CI ve candidate tekrar
   doğrulanır; staged bytes execution öncesinde tekrar kontrol edilir.
4. Adapter yalnız tam `--preflight-only` argv'si için ayrı dala girer; production
   `--start`/`--service` dispatcher'ını veya prepare/service callback'lerini kurmaz.
   Mevcut read-only deployment lock ve non-mutating `FirstProduction.preflight`
   gövdesi korunur. Approval callback'i bu dalda yalnız provenance doğrular;
   tarihsel `compatibility_coherence_approval` event adı release yetkisi vermez.
   Resources, runtime/seal/snapshot, env, read-only migration plan, credentials,
   browser, runner ve offline-install kontrolleri korunur. Backup/migration apply,
   cutover/restart veya authenticated smoke çalıştırılmaz. Geçici source/stage
   dizinleri normal çıkışta ve exception'da temizlenir; crash kalıntısı release
   yetkisi veya tekrar kullanılabilir HOST_READY kanıtı değildir.

`validate_approval()` yeni scope'u reddeder; dosyayı `approval.json` diye yeniden
adlandırmak yetki vermez. Legacy `--start` ve approval install/renew CAS politikası
değişmedi. Canonical **`release`** için mevcut politika exact-main + exact CI +
interaktif **DEPLOY** authorization'dır (`DAILY-RELEASE.md`). Önceden mevcut bağımsız
reviewed approval, bu günlük release yolunun şartı değildir; yeni reviewer veya
no-self-approval politikası eklenmemiştir. Bu yolun authorization acceptance kümesi
genişletilmemiştir. HOST preflight PASS bir deploy onayı veya deploy başarısı değildir.

Source değişikliği normal commit → push → PR CI → normal merge → yeni exact-main
CI zincirinden geçmelidir. Launcher bytes değiştiğinde kurulu artifact ile eşitlik
kontrolü `CONTROL_PLANE_UPDATE_REQUIRED` verir. Yeni exact-main'deki launcher hash'i
ayrı review ve kontrollü installation gerektirir; kaynak geliştirme/preflight bunu
otomatik kurmaz. Eski SHA yeni main yerine kullanılamaz.

## Post-merge: bootstrap DATA kurulumu (çalıştırılmadı)

Önce PR CI, merge ve main CI green olmalı. Bağımsız review kanalından exact merged
SHA ve o SHA'daki bootstrap SHA256 alınmalı; mutable checkout'un bildirdiği hash
tek başına review değildir. VS Code/Cline/Codex kapatılır, `free -m` kontrol edilir
(deployment resource gate ayrıca en az 2816 MiB available ve load sınırı ister).

Normal kullanıcıyla exact merged commit temiz checkout hazırlanır. Operatör root
shell'inde aşağıdaki değişkenlere **bağımsız doğrulanmış gerçek değerleri** atar:
`MERGED_SHA`, `REVIEWED_BOOTSTRAP_SHA256`, `REVIEWED_APPROVAL_SHA256`.
Kaynak path: `/opt/sosyospark/workspace/projectsosyospark`.

```sh
set -eu
SOURCE=/opt/sosyospark/workspace/projectsosyospark
test -n "$MERGED_SHA" && test -n "$REVIEWED_BOOTSTRAP_SHA256"
namei -l /usr/local/sbin
# /, /usr, /usr/local, /usr/local/sbin: root-owned, no group/other write,
# no symlink. Aksi durumda dur; burada ownership repair yapma.
umask 077
TMP=$(mktemp -d /root/sosyospark-bootstrap.XXXXXXXX)
cat "$SOURCE/infrastructure/deployment/bootstrap.py" > "$TMP/bootstrap"
printf '%s  %s\n' "$REVIEWED_BOOTSTRAP_SHA256" "$TMP/bootstrap" | sha256sum -c -
test ! -e /usr/local/sbin/.sosyospark-deploy.new
test ! -L /usr/local/sbin/.sosyospark-deploy.new
install -o root -g root -m 0755 "$TMP/bootstrap" /usr/local/sbin/.sosyospark-deploy.new
printf '%s  %s\n' "$REVIEWED_BOOTSTRAP_SHA256" /usr/local/sbin/.sosyospark-deploy.new | sha256sum -c -
mv -T /usr/local/sbin/.sosyospark-deploy.new /usr/local/sbin/sosyospark-deploy
stat -c '%U:%G %a %n' /usr/local/sbin/sosyospark-deploy
sha256sum /usr/local/sbin/sosyospark-deploy
```

`/usr/local/sbin/.sosyospark-deploy.new` önceden varsa veya symlink ise dur;
kurulumdan önce `test ! -e ... && test ! -L ...` ile yokluğu doğrula. İlk kurulumda
state de mevcut olmamalı; upgrade ayrı review gerektirir. Root state kurulumu:

```sh
test ! -e /var/lib/sosyospark-deploy && test ! -L /var/lib/sosyospark-deploy
install -d -o root -g root -m 0711 /var/lib/sosyospark-deploy
install -d -o root -g root -m 0755 /var/lib/sosyospark-deploy/staging
install -d -o root -g root -m 0700 /var/lib/sosyospark-deploy/logs
```

Önce `/var/lib` parent owner/mode/symlink kontrolü yapılır. Eski
`/opt/sosyospark/first-deploy-approval.json` değiştirilmez veya taşınmaz.

## Approval oluşturma: aday kendi kendini onaylayamaz

Normal kullanıcıyla (root değil), temiz exact merged checkout üzerinde:

```sh
python3 -B /opt/sosyospark/workspace/projectsosyospark/infrastructure/deployment/approval-request.py \
  --candidate /opt/sosyospark/workspace/projectsosyospark --commit "$MERGED_SHA" \
  > /tmp/sosyospark-approval-request.json
```

Bu dosya **untrusted review request**'tir; varsayılan compatibility/smoke değerleri
bilerek deploy'u reddeder. Bağımsız review exact commit/tree, her dosya SHA256,
source/tooling fingerprint, candidate root, expiry ve rollback compatibility'yi
doğrular. Operatör yalnız doğrulanmış kopyada compatibility'yi
`old_api=true,new_api=true,worker=true,drain_required=false`, smoke policy'yi
`read-only-required-designated-message-optional` yapar. Expiry en çok 24 saat,
tercihen 1 saat olmalı. Son reviewed JSON hash'i bağımsız olarak kaydedilir.

Root yalnız DATA kopyalar; JSON'u source/eval etmez:

```sh
cat /tmp/sosyospark-approval-request.json > "$TMP/approval.json"
printf '%s  %s\n' "$REVIEWED_APPROVAL_SHA256" "$TMP/approval.json" | sha256sum -c -
test ! -e /var/lib/sosyospark-deploy/approval.json
test ! -L /var/lib/sosyospark-deploy/approval.json
chown root:root "$TMP/approval.json"
chmod 0600 "$TMP/approval.json"
/usr/local/sbin/sosyospark-deploy --approval-install \
  --candidate /opt/sosyospark/workspace/projectsosyospark --commit "$MERGED_SHA" \
  --reviewed-approval "$TMP/approval.json" \
  --reviewed-approval-sha256 "$REVIEWED_APPROVAL_SHA256"
```

Initial install hedefin **yokluğunu** kilit altında yeniden denetler; existing
dosyayı asla ezmez. Canonical `/opt/sosyospark/.release-switch.lock` mevcut,
root:root regular single-link ve group/other write kapalı olmalıdır. Eksik/güvensiz
lock otomatik yaratılmaz veya onarılmaz; ayrı host kurulum review'i gerekir.

## Approval Renewal / Rotation

Bu prosedür mevcut `/var/lib/sosyospark-deploy/approval.json` önceki release'e
aitken yeni independently-reviewed release approval'ını kurmak içindir.
Initial install yerine açık `--approval-renew` kullanılır. Bu belge ve örnekler
production üzerinde bu geliştirme görevi kapsamında **çalıştırılmamıştır**.
Yeni eylemler için yukarıdaki bağımsız bootstrap DATA upgrade review'i gerekir;
mutable repository Python dosyasını root çalıştırmak yasaktır.

1. Mevcut approval'ın beklenen SHA256 değerini review başlangıcında root shell'de
   kaydet; JSON içeriğini loglama. Önce owner/mode ve ancestor güvenliğini kontrol et:

   ```sh
   namei -l /var/lib/sosyospark-deploy/approval.json
   stat -c '%U:%G %a %F %h' /var/lib/sosyospark-deploy/approval.json
   EXPECTED_CURRENT_SHA256=$(sha256sum /var/lib/sosyospark-deploy/approval.json | cut -d ' ' -f 1)
   ```

   Beklenti root:root 0600, symlink olmayan tek-link regular file'dır. Bu hash'i
   review kaydına bağla; CAS hatasını aşmak için körlemesine yeni hash alıp tekrarlama.

2. Yukarıdaki unprivileged request üretimini yeni exact candidate/commit için yap.
   Bağımsız reviewer request'in candidate/root, commit nesnesi/tree, tüm manifest
   SHA256'ları, source/tooling fingerprint'leri, compatibility/smoke ve expiry'sini
   inceler. Ayrı approval şeması veya self-approval yoktur. Son reviewed JSON'un
   SHA256'sını bağımsız kanaldan `REVIEWED_APPROVAL_SHA256` olarak al. Yerel hash
   hesaplamak review yerine geçmez. Request'ten yalnız reviewed karar/expiry
   güncellemeleri yapılır; exact kaynak bağları değiştirilemez.
3. Reviewed artifact'ı root-controlled ancestor'lar altındaki private bir regular
   dosyaya DATA olarak al (`$TMP/approval.json`, root:root 0600). Symlink/hardlink,
   special file veya writable ancestor kabul edilmez. Hash'i doğrula ve kurulu
   canonical bootstrap'ı çağır:

   ```sh
   printf '%s  %s\n' "$REVIEWED_APPROVAL_SHA256" "$TMP/approval.json" | sha256sum -c -
   /usr/local/sbin/sosyospark-deploy --approval-renew \
     --candidate /opt/sosyospark/workspace/projectsosyospark --commit "$MERGED_SHA" \
     --reviewed-approval "$TMP/approval.json" \
     --reviewed-approval-sha256 "$REVIEWED_APPROVAL_SHA256" \
     --expected-current-sha256 "$EXPECTED_CURRENT_SHA256"
   printf '%s  %s\n' "$REVIEWED_APPROVAL_SHA256" /var/lib/sosyospark-deploy/approval.json | sha256sum -c -
   stat -c '%U:%G %a %F %h' /var/lib/sosyospark-deploy/approval.json
   ```

**Fail-closed koşulları:** root/kurulu bootstrap koşulu, iki exact SHA256,
mevcut dosyanın SHA256 ve inode/metadata CAS eşleşmesi, artifact hash'i, mevcut
approval doğrulayıcısının schema/scope/actions/commit/candidate/root/fingerprint/
compatibility/smoke/expiry kontrolleri, candidate bytes/tree doğrulaması zorunludur.
Traversal, symlink, hardlink, special file, güvensiz owner/mode, bozuk history,
eksik veya aktif canonical lock, I/O/fsync hataları işlemi başarısız kılar.
Expiry yayınlamadan hemen önce tekrar doğrulanır. Önceki approval'ın expiry'sinin
geçmiş veya eski candidate'a ait olması normaldir: arşiv güveni mevcut güvenli
dosyanın **exact beklenen SHA256 bytes** eşleşmesidir; eski approval tekrar deploy
yetkisi kazanmaz ve yeni release'in bağlarıyla doğrulanmaya çalışılmaz.

**Arşiv ve atomiklik:** Önce eski bytes
`/var/lib/sosyospark-deploy/approval-history/<EXPECTED_CURRENT_SHA256>.json`
altında hash doğrulamalı ve fsync edilmiş olarak korunur. History root:root 0700,
dosya root:root 0600 regular single-link'tir; mevcut aynı hash kaydı doğrulanır,
asla körlemesine üzerine yazılmaz. Yeni approval state dizininde unique 0600
temporary file'a yazılır; root ownership, flush/fsync ve tekrar SHA doğrulaması
sonrasında `os.replace` ile aynı filesystem'de atomik yayınlanır, state directory
fsync edilir. Eski approval önceden silinmez. Rename öncesi hata eski approval'ı
korur; rename sonrası directory-fsync hatasında komut başarısız olabilir ama yeni
dosya tamdır ve eski bytes arşivdedir. Kör retry yerine installed hash/state
incelenir. Crash'te aktif hedef eski veya yeni tam dosyadır; partial JSON değildir.
Başarısız denemeden kalan private temporary/history kayıtları trust anchor değildir;
ayrı bakım review'i olmadan kaldırılmaz. History otomatik prune edilmez.

**Deployment lock/race garantisi:** Renewal baştan sona existing
`/opt/sosyospark/.release-switch.lock` inode'u üzerinde deployment ile aynı
exclusive non-blocking `flock` tutar; ayrı lock namespace yoktur. Aktif deployment
renewal'ı, renewal da deployment'ın lock almasını engeller. Review sonrasında başka
renewal olursa beklenen SHA tutmaz. Final CAS inode/metadata değişimini de reddeder.
Detached launcher henüz lock almadan kuyrukta bekliyorsa, staged adapter canonical
lock içindeki mevcut approval kontrolünde superseded stage'i reddeder; yeni approval
ile yeniden bootstrap/preflight gerekir. Lock dosyası hiçbir operatör tarafından
silinmemeli/replace edilmemelidir: canonical base uygulama kullanıcısına ait mevcut
host layout'udur, inode istikrarı deployment protokolünün ortak önkoşuludur; renewal
lock inode değişimini yayınlama öncesinde de denetler. Root'un protokol dışı keyfi
filesystem yazılarına karşı `flock` bir güvenlik izolasyonu değildir.

Designated smoke oturumu ayrı güvenli operatör kanalından
`/var/lib/sosyospark-deploy/admin-users-smoke-input.json` içine root:root 0600
olarak sağlanır. Değerler komut satırına/log/commit'e yazılmaz. Eski private input
ve approval bu task'ta okunmaz/taşınmaz. Token gerekli değilse üretildiğini varsayma.

## HOST preflight komutu (deployment yetkisi değildir)

```sh
sudo /usr/local/sbin/sosyospark-deploy \
  --candidate "$IMMUTABLE_CANDIDATE" --commit "$MERGED_SHA" --preflight-only
```

`IMMUTABLE_CANDIDATE`, yukarıdaki exact inventory koşullarını sağlayan canonical
source export olmalıdır; writable checkout değildir. Exit 0 yalnız HOST readiness
anlamına gelir. Release ayrı yetkilendirilir; canonical günlük giriş `release`
komutudur. Mevcut bağımsız reviewed artifact kullanan legacy exact-candidate yol:

```sh
sudo /usr/local/sbin/sosyospark-deploy \
  --candidate /opt/sosyospark/workspace/projectsosyospark --commit "$MERGED_SHA" --start
```

Detached unit/log kimliğini launcher çıktısından al; loglar
`/var/lib/sosyospark-deploy/logs` altında. Başarıdan sonra read-only ledger ile
0056'nın exact hash/order uygulanmasını, API/Web/Worker health'i, Social Passport
davranışını ve current/previous seal + rollback compatibility kanıtını doğrula.
Migration apply veya verify hatası aktivasyonu engeller; schema geri alınmaz.

## CURRENT_REFERENCES_TO_OLD_APP

2026-09-12 salt okunur host incelemesi:

- `/etc/systemd/system/sosyospark-api.service`,
  `/etc/systemd/system/sosyospark-web.service`,
  `/etc/systemd/system/sosyospark-worker.service`: temel WorkingDirectory/ExecStart
  eski app'e bağlı; etkin `20-release.conf` drop-in'leri current kullanıyor.
- `/opt/sosyospark/app/infrastructure/scripts/run-production-deploy.sh` doğrudan
  eski app altındaki detached Python'u başlatıyor; eski prepare script'i aynı
  app'ten snapshot alıyor. Legacy baseline/first-release yardımcıları da bu tarihi
  yolu kullanıyor; canonical yeni adapter bu yollara girmez.
- Eski deployment runbook'ları/komut geçmişi canonical değildir. `/usr/local/bin`,
  `/usr/local/sbin`, `/etc/sudoers.d` taramasında ilgili deploy launcher bulunmadı.
- Current gerçek hedefi:
  `/opt/sosyospark/releases/20260911T202102Z-e0285c4ba70c/app`.
- `/opt/sosyospark/shared/production.env` halen
  `/opt/sosyospark/app/.env.local` symlink'idir (yalnız pointer okundu, secret
  içeriği okunmadı). Bu gerçek runtime ve rollback bağımlılığıdır.
- `/opt/sosyospark/workspace/projectsosyospark/infrastructure/scripts/prepare-shared-env.sh`
  tarihi eski env kaynağını kullanır. Disaster-recovery runbook'ları da eski env,
  Docker compose ve legacy prepare/build yollarını tarif eder; retirement öncesi
  ayrı operasyonel review ile güncellenmelidir.

## POST_DEPLOY_RETIREMENT_CHECKLIST

1. Reviewed trusted bootstrap installed; hash/owner/mode doğrulandı.
2. Root state ve yeni approval doğru; eski state trust anchor değil.
3. Üç temel systemd unit'inden de eski app bağımlılığı kaldırıldı (yalnız drop-in
   maskelemesi yeterli değil); effective unit ve drop-in kontrol edildi.
4. Deploy/sudo launcher'larında eski app bağımlılığı yok; eski sudo komutu iptal.
5. Current release ve tüm servisler healthy.
6. Previous release, seal, environment ve application rollback yolu healthy.
7. Backup/archive doğrulandı; restore kanıtı mevcut.
   Shared production env eski app dışındaki private, doğru owner/mode'lu regular
   dosyaya güvenli DATA kopyasıyla ayrıştırıldı; değer/log ifşası olmadan byte ve
   runtime environment eşdeğerliği doğrulandı. Bu işlem deployment dışında ayrı
   onaylı bakım adımıdır; current/previous snapshot kanıtı yenilendi. Symlink eski
   app'e bağlı kaldığı sürece removal kesinlikle yasaktır.
8. Systemd, launcher/sudo, operational scripts/runbooks ve pointer'larda final
   reference scan: sıfır ilgili eski app bağımlılığı.
9. Ancak bundan sonra `/opt/sosyospark/app` archive/remove için ayrı onay/task.

Bu source task'ında install, state/approval yaratma, preflight, deploy, restart,
pointer değişimi, DB yazma, eski app archive/remove **yoktur**.
