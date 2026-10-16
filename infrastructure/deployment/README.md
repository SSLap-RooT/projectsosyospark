# Privileged giriş noktası güvenlik güncellemesi

Canonical deployment yolu [SECURE-CONTROL-PLANE.md](SECURE-CONTROL-PLANE.md)
belgesindedir. Aşağıdaki tarihi mutable-repo sudo örnekleri privileged giriş
olarak kullanılmamalıdır; yalnız kurulu `/usr/local/sbin/sosyospark-deploy` kullanılır.

# Immutable deployment infrastructure — PREPARED, NOT ACTIVATED

Detached first-release entrypoint and stricter approval/migration/health contract:
see `/opt/sosyospark/app/infrastructure/deployment/DETACHED.md`. That workflow
supersedes manual first-release sequencing below; it remains blocked on reviewed
compatibility/coherence evidence and a safe authenticated Admin smoke script.

All shell entrypoints default to dry-run where they can mutate releases. Invoke
with `bash`; installing executable bits is not necessary. No existing service,
legacy env wrapper, API/Worker/Web source, or production artifact is changed by this work.
Actual service: `sosyospark-api.service` (not `sosyopark-api.service`).

## Layout and environment

```text
/opt/sosyospark/app/                         legacy source/runtime, untouched
/opt/sosyospark/releases/<release-id>/app/  independent workspace + dependencies + builds
/opt/sosyospark/releases/<release-id>/validated.json  SHA-256 sealed inventory
/opt/sosyospark/releases/<release-id>/build.started   no reuse after failed build
/opt/sosyospark/releases/<release-id>/production-gate.json  operator approval
/opt/sosyospark/current -> releases/<id>/app
/opt/sosyospark/previous -> releases/<previous-id>/app
/opt/sosyospark/shared/production.env -> /opt/sosyospark/app/.env.local
/opt/sosyospark/backups/                    timestamped verified PostgreSQL dumps
```

Current env is mode 0600 owned by sosyospark (uid/gid 998), shell-sourced by
`/opt/sosyospark/app/infrastructure/scripts/run-with-env.sh`. That wrapper is
unchanged. New release-only wrapper uses the shared path, preserving shell env
semantics (systemd EnvironmentFile is NOT an equivalent substitute). Future shared
symlink avoids moving or duplicating secrets. Legacy source must remain while the
symlink points there. Future secret relocation/rotation is a separate operation.
Do not use shell tracing, print environment contents, or commit build logs with secrets.

Future provisioning (NOT executed):

```bash
install -d -o sosyospark -g sosyospark -m 0750 /opt/sosyospark/releases /opt/sosyospark/shared
test ! -e /opt/sosyospark/shared/production.env && test ! -L /opt/sosyospark/shared/production.env
ln -s /opt/sosyospark/app/.env.local /opt/sosyospark/shared/production.env
```

## Prepare/build/validate

`/opt/sosyospark/app/infrastructure/scripts/prepare-release.sh` creates a unique
UTC/random directory only with `--execute`, as sosyospark. It copies no node_modules,
dist, .next, env, Git metadata, caches, backups or test output, and does not follow
source links. The workspace must not be edited while snapshotting (operational
source freeze; this is a filesystem snapshot, not a Git operation).

`/opt/sosyospark/app/infrastructure/scripts/build-release.sh RELEASE_APP --execute`
is a root launcher. Offline pnpm 9.15.9, frozen lock, copy import (not hardlinks),
filtered API/Worker/Web dependency closure and ignored dependency lifecycle scripts avoid
upgrades or live node_modules reuse. Missing store entries/native binaries fail
closed; review and pre-populate the store in a separate controlled step, never
silently retry online or enable all postinstall scripts.

Updated measured server: 3 CPU, 6929 MiB (6.77 GiB) RAM, 2047 MiB swap, latest prior read-only measurement 4178 MiB available;
systemd 249, unified cgroup v2 with cpu/memory/io. Availability fluctuates;
the helper still requires >=2816 MiB MemAvailable before every launch.
Build is capped at one CPU, MemoryHigh 1536 MiB, MemoryMax 2048 MiB, zero build
swap, node heap 1280 MiB, Nice 15, idle I/O, one-hour timeout, whole build-cgroup
termination on OOM. This may cause Next build failure; do not raise limits blindly.
Use a lower-load maintenance window or compatible external build server if needed.
No claim of successful build or resource-unit runtime validation is made in this task.

Systemd sandbox makes filesystem read-only except the staged app, local store and
private tmp. config -> contracts -> database -> ui -> API -> Web builds are serial,
under one global flock. UI/config/contracts are required runtime workspace packages,
not unrelated rebuilds. Staging-only Next config injection sets cpus=1 and disables
workerThreads. It fails if the expected config structure changes. No live config edit.

Validation checks API entrypoint, workspace exports, Next BUILD_ID/manifests/static
and required-server-files entries, dependency directory, no secrets/external links,
then hashes the complete release (except mutable Next cache). A failed/attempted
release is retained, never cleaned/rebuilt. Create another release instead.
Immutability here is enforced by no-rebuild policy and seal verification, not a
read-only filesystem: Next cache may write and the service account owns prepared
files. A future dedicated builder/read-only runtime hardening phase can strengthen it.

## Activation and rollback

Run validate before every switch. activate-release.sh and rollback-release.sh take
one canonical absolute RELEASE_APP plus optional --execute; default is read-only.
Python uses a root-only no-follow lock and same-directory temporary symlink plus
os.replace/fsync: current is never absent. Previous is persisted first. Old releases
are never deleted. Rollback accepts ONLY the known previous release, validates both
releases, switches pointers only; it does NOT restart services or touch the DB.

Activation additionally requires operator-created production-gate.json adjacent to
app, after actual backup/migration/schema-compatibility checks:

```json
{
  "release": "/opt/sosyospark/releases/RELEASE_ID/app",
  "backup_verified": true,
  "migration_verified": true,
  "old_code_schema_compatible": true
}
```

This is an operator attestation, not an automatic DB verifier. Do not create it in
advance. DB migrations are forward-only; old application compatibility must be
reviewed before permitting rollback. Serialize the entire real deployment, not just
the pointer switch. No automatic DB rollback is ever appropriate.

## First cutover: implemented, NOT executed

`/opt/sosyospark/app/infrastructure/scripts/prepare-baseline.sh --execute --confirm-runtime-coherence`
requires explicit confirmation that disk artifacts/dependencies correspond to running
processes (hashes cannot prove what an already-running Node process loaded earlier).
It copies the legacy tree INCLUDING old API/Worker dist, Web .next, workspace dist, sources,
configs and node_modules. It does not install dependencies or rebuild newer sources.
Secrets/caches/logs are excluded. It compares source-before/source-after/copy hashes,
checks service start times, validates as the runtime user, seals, and records baseline
proof. Only new snapshot metadata is written. Failure retains the snapshot for review.
A source/runtime write freeze by operators is mandatory; active cache is excluded.
No current/previous pointers are created by baseline capture.

Shared env helper defaults to dry-run. Future explicit --execute creates only the
shared symlink to the existing 0600 env; legacy env remains untouched.

First execute invocation (FUTURE ONLY, replace baseline path with actual sealed path):

```bash
bash /opt/sosyospark/app/infrastructure/scripts/deploy-release.sh --execute --bootstrap-baseline /opt/sosyospark/releases/BASELINE_ID/app --approve-schema-compatible --confirm-source-frozen --approve-first-systemd-install
```

Normal later deployment omits bootstrap/systemd-install flags. Whole workflow uses
the same exclusive lock as pointer tools. Preflight checks resources, local/public
health, env, baseline/pointers, journal compatibility, disk, service configuration.
Fresh PostgreSQL custom dump is read through pg_restore --list (not a restore test).
Backup credentials remain container-local. Builds are serial and sealed. Migration
uses established db:migrate and compares applied SHA-256 hashes with journal entries.
Only after migration verification does bootstrap durably set baseline and previous,
then current to new release. First-cutover overrides install ONLY after current exists;
this avoids pointing auto-restarting services at a nonexistent path during builds.
Explicit approval is required. Original unit files and legacy artifacts remain intact.

API then Worker then Web restart/health, followed by HTTPS smoke, precede successful.json.
Failure after switch atomically restores known baseline/previous, checks its seal,
restarts API then Worker then Web, and prominently reports migrations remain applied. A corrupt
failed release does not prevent restoring a valid previous release. Failed rollback
is reported as CRITICAL; no uncontrolled retry. Health attempts are bounded (12).
SIGTERM/normal exceptions trigger recovery; SIGKILL/power loss cannot run cleanup.
After such interruptions inspect pointers and marker files before any retry; never
rerun bootstrap blindly. Two pointer updates are individually atomic, not one combined
filesystem transaction. Previous is persisted before current can change.

First-install templates now cover all three services. Do not manually install an
API/Web-only subset. The approved future orchestrator installs API, Worker and Web
overrides only after current exists. No overrides are installed during preparation.

Execute mode is implemented but NOT production-tested. It performs reachability/
readiness/session smoke, not authenticated Admin Users feature acceptance. That
remains a targeted post-deploy operator task with approved test accounts.

## Retention and validation

No cleanup implementation or automatic deletion. Future policy: always retain
current, previous, baseline until first cutover acceptance, all failed releases until
review, and at least five recent successful releases. Cleanup must resolve/protect
both pointers under a deploy lock, preview candidates, require explicit approval,
and never follow symlinks. Database backup retention is independent.

Safe checks:

```bash
python3 -B /opt/sosyospark/app/infrastructure/deployment/test_release.py
bash /opt/sosyospark/app/infrastructure/scripts/prepare-release.sh --dry-run
bash /opt/sosyospark/app/infrastructure/scripts/deploy-release.sh --dry-run
```

Test fixtures live exclusively under /tmp. No production build, migration,
current/previous creation, backup, restart or installed override is needed.

## Updated resource decision and validation boundaries

2816 MiB available guard KEPT: 2048 MiB cap + 768 MiB headroom. Total RAM increased,
but observed available RAM did not justify increasing budget. CPUQuota=100%,
MemoryHigh=1536M, MemoryMax=2048M, MemorySwapMax=0, Nice=15, idle IO, heap=1280 MiB
remain intentional. One-minute load exceeding CPU count also blocks launch. Guards
run at preflight and again under build lock. OOM kills build cgroup, not production;
no automatic memory escalation. This mitigates starvation, not an absolute guarantee
against unrelated host-wide memory pressure. No production resource scope was run.

Retention must protect current, previous, baseline and configurable recent successes
(default five); no cleanup code is enabled, especially during interrupted activation.

Additional safe test: `python3 -B /opt/sosyospark/app/infrastructure/deployment/test_deploy.py`.
Tests inject fake backup/build/migration/service operations; only /tmp pointers change.

## Worker-aware release contract

Worker is release-coupled: its compiled runtime is
`/opt/sosyospark/app/apps/worker/dist/main.js`, launched by
`sosyospark-worker.service` through the legacy env wrapper and pnpm. It imports
workspace config/database dist and mutates the shared auction/payment/reminder
schema. Permanent API-new/worker-legacy skew is NOT supported. It has no HTTP port.
The existing worker health script checks Redis, not the running worker, and can
create BullMQ metadata; deployment does not invoke it.

The same snapshot now installs the worker dependency closure, builds config ->
contracts -> database -> ui -> API -> Worker -> Web serially, and requires worker
main/logger/redis artifacts. Full inventory seals cover all worker code/dependencies.
The uninstalled worker override uses `/opt/sosyospark/current` and the shared env
wrapper. Resource limits and build concurrency are unchanged; runtime worker
concurrency is not changed by this deployment policy.

Baseline copies existing worker dist/dependencies WITHOUT rebuilding newer source.
All three service start times plus worker invocation/PID identity are compared
before/after capture. Operator coherence approval must explicitly cover worker
and shared package artifacts: disk hashes cannot prove what old Node processes
previously loaded. A baseline without worker artifacts fails validation/bootstrap.

Future order: migration verification -> pointer switch -> API health -> Worker
health -> Web health -> public smoke. Worker depends directly on PostgreSQL/Redis,
not API HTTP, but shares API data semantics; this order validates the API before
background consumers, then Web. Sequential restart has a temporary mixed-version
window. Schema compatibility approval MUST also cover old/new job/data semantics,
pending jobs, and old worker operation during migration. Incompatible changes block
this workflow and require a separately reviewed quiescence/drain design.

Worker kontrolü active/running durumu, servis cgroup'unda tek derlenmiş Node worker,
seçilen release ile eşleşen gerçek CWD ve sabit MainPID/child PID, InvocationID,
NRestarts gerektirir. Invocation kapsamlı `worker_ready` kanıtı sunucu tarafında
filtrelenerek alınır ve 45 saniyelik monotonic deadline içinde 1 saniye aralıkla
beklenir. Kanıt süreç başlangıcında yalnız bir kez yazıldığı için satır sayısıyla
sınırlı bir kuyruk onu uzun ömürlü worker'da kaybeder; bu yüzden readiness sorgusu
`-n` kırpmasına tabi değildir. Hata taraması ayrıca invocation kapsamlı son 200
satır üzerinde yapılır. Yalnız ilk activating/henüz oluşmamış süreç veya eksik
readiness kanıtı retry edilir; ölüm, kimlik/release değişimi ve hata kayıtları
derhal reddedilir. Komut timeout'ları kalan süreyle sınırlıdır. Readiness sonrasında
10 saniyelik kararlılık gözlemi, journal ve son süreç kimliği kontrolü zorunludur.
Eksik kanıt PASS vermez. Bu kontrol başarılı DB işi kanıtı değildir; `worker_ready`
Redis başlangıcını doğrular, tüm business bağımlılıklarını değil.

Canonical controller'da `validate_web`, API readiness yaklaşımıyla uyumlu olarak
45 saniyelik monotonic deadline ve 1 saniyelik retry kullanır. Next.js süreci veya
3000 listener'ı henüz oluşmamışsa, curl bağlantı/timeout/boş yanıt/receive hataları
(7, 28, 52, 56) oluşursa beklenir. Beklenmeyen HTTP durumları (503 dahil), diğer
protokol/config hataları, süreç ölümü, yanlış CWD/cgroup/port sahibi veya kimlik
değişimi beklenmeden reddedilir. HTTP öncesi/sonrası kimlik kontrolü ve ardından
10 saniyelik kararlılık gözlemi korunur. API'nin mevcut HTTP retry davranışı değişmez.
Bu süreler readiness bekleme sınırıdır; sonraki kararlılık gözlemi ayrı aşamadır.

20260914T004802Z-bed184b60265 olay release'inin controller kaynağında Web,
`strict_health -> deploy.health -> socket.create_connection` yolunu kullanıyordu.
Listener oluşmadan alınan `ConnectionRefusedError`, yalnız `ActivationFailure`
yakalayan dalın dışına çıktığı için aynı saniyede FAIL üretebiliyordu. Olay
kaynağının mock'lu tekrarında T=0'da sıfır retry ile bu hata doğrulandı; eski
exception kaydı olmadığından ilk production exception'ın metni doğrulanmış değildir.
Bu socket yolu güncel main'de daha önce Web readiness ile değiştirilmiştir.

Kalan ilk `MainPID=0` geçişi de regression testinde `Missing launcher` ile anında
başarısız oluyordu. Artık yalnız active/running, geçerli cgroup/invocation/restart
kanıtı ve daha önce gözlenmemiş launcher durumunda deadline içinde beklenir.
Invocation/restart kimliği bekleme boyunca sabittir; pozitif fakat cgroup dışında
PID veya gözlenmiş launcher'ın kaybı beklenmez. API/Worker retry politikası değişmez.
`validate_web FAIL` JSON kaydı allowlist'li `validation_reason` içerir; deadline
bekleme sonunda dolarsa `readiness_timeout` ve son bekleme sınıfı
`last_validation_reason` olarak yazılır. Ham exception/komut çıktısı loglanmaz.

Automatic rollback restores one pointer and restarts/validates API -> Worker -> Web.
It attempts remaining component restarts even if one rollback health check fails;
only all-component success permits ROLLBACK PASS. Failures require operator action,
never a false claim of synchronization. No DB or completed-job rollback occurs.
The low-level rollback shell helper remains POINTER-ONLY, not a completed rollback;
manual users must finish and validate all three restarts under operator coordination.
Power loss/SIGKILL and failed service restarts cannot guarantee synchronized runtime.

Temporary tests include established/first-cutover worker failure, all-component
version recovery, missing/tampered worker artifacts, old-artifact baseline copying,
worker crash-loop/readiness rejection, and wrong-release cwd rejection.

## WEB_ONLY runtime kimliği

Yalnız web değişikliğinde sadece web servisi yeni release üzerinden başlatılır.
API ve worker için yeni release dizininde çalışma şartı aranmaz; preflight'ta
doğrulanmış release, süreç ve invocation kimliklerinin korunması şartı aranır.
Son kontrol bütün servislerin aktif ve gözlenebilir olduğunu, web'in yeni release
üzerinde çalıştığını ve kontrol sırasında runtime/pointer durumunun değişmediğini
doğrular. Tam yayın politikalarında üç servisin de yeni release üzerinde olması
zorunluluğu korunur.

Sonraki yayının preflight ve cutover kontrolleri de bu karma yerleşimi destekler.
Eski backend release'i ancak canonical release yolu, değiştirilmemiş mühürlü
artifact'lar ve kaynak provenance kaydıyla doğrulanırsa kabul edilir. Backend
release'i ile current kaynak manifesti arasındaki fark sadece WEB_ONLY veya
NO_CHANGE olabilir. Backend, ortak paket, bağımlılık, veritabanı veya kontrol
düzlemi farkı varsa işlem durur. Snapshot hem current hem korunan runtime
mühürlerini ve süreç kimliklerini takip eder; environment/health kontrolleri ve
rollback yetkilendirme politikası kaldırılmaz.

16 Ekim 2026 olayında web cutover ve admin smoke başarılıyken eski son kontrol,
API/worker eski release'te kaldığı için runtime_identity_mismatch üretmiştir.
Bu durumda arayüz değişiklikleri görünür olabilir; bu, deployment SUCCESS demek
değildir. Düzeltme geçmiş FAIL sonucunu yeniden yazmaz, successful.json üretmez
ve kendi başına deploy/restart yapmaz. Yeni aday yalnız exact-main CI yeşili ve
operatörün ayrıca yetkilendirdiği normal yayın akışıyla kullanılmalıdır.

Regresyonlar: `test_runtime_layout.py`; tam yalıtılmış paket:
`bash infrastructure/deployment/test-isolated.sh`. Bu testlerdeki SWITCH ve
Deployment successful çıktıları geçici fixture dizinlerine aittir, canlı yayın
değildir.

## Auth runtime review bağlaması

`auth-runtime-review.json`, derlenmiş auth runtime'ının (`session.service.js`,
`session-token.js`, `session-expiry.js`) incelendiğini belgeleyen bir özet listesidir.
Bağlama **build zamanında** kurulur: yeni release derlendikten sonra
`auth-runtime-bind.mjs`, release'in kendi `dist` dosyalarını aynı release ile gelen
manifestle karşılaştırır. Uyuşmazlık `AUTH_RUNTIME_UNREVIEWED` sebebiyle aynı deploy
içinde durdurur; ayrıntı veya komut çıktısı loglanmaz.

Bu yüzden auth runtime'ını (`apps/api/src/auth/**`) değiştiren her commit, derlenmiş
çıktının sha256 değerlerini `auth-runtime-review.json` içinde **aynı commit'te**
güncellemek zorundadır. Aksi halde build aşaması durur — hata bir sonraki deploy'un
preflight'ına ertelenmez.

Preflight'taki `smoke_credentials` diagnostic'i manifesti **karşılaştırmaz**; canlı
release'in derlenmiş runtime'ını çalıştırıp salt-okunur DB kanıtı üretir. Adayın
manifestini canlı `dist` ile karşılaştırmak, auth runtime'ını değiştiren hiçbir adayın
preflight'ı geçememesi anlamına geliyordu; bu bağ kaldırıldı. Bir release'in manifesti
ile kendi build'i arasındaki tutarlılık build zamanında bir kez ve kalıcı olarak
kurulduğu için, canlı release'in incelenmiş olduğu garantisi zincirleme korunur.
