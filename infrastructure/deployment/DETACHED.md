# Güvenlik güncellemesi

Bu belgedeki eski mutable-root launcher komutları emeklidir. Canonical kurulum,
approval ve çalıştırma yolu için [SECURE-CONTROL-PLANE.md](SECURE-CONTROL-PLANE.md)
izlenmelidir. Repo script'ini sudo ile çalıştırmayın.

# Detached first production deployment — prepared, NOT launched

## Gerçek, mutation yapmayan ön kontrol

`sudo bash /opt/sosyospark/app/infrastructure/scripts/run-production-deploy.sh --preflight-only`
aynı deployment lock, umask ve `FirstProduction.preflight` kod yolunu çalıştırır.
Backup, staging, build, migration apply, override ve pointer işlemlerine girmez.
RAM hatası sonraki non-mutating kontrolleri engellemez; çıkış yine başarısızdır.
Gerçek deploy RAM hard gate'i değişmemiştir. Shared env önceden hazırlanmış olmalıdır.
Seal/proof, servis başlangıç kimliği ve runtime/dependency hash'leri eşleşen baseline
yeniden kullanılır. Eşleşmeyen/partial baseline kullanılmaz veya silinmez; preflight-only
yeni capture gereksinimiyle durur, gerçek deploy güvenli capture yoluna döner.
Yeni capture sınırı detached umask 0077 altında da açıkça 0750 ayarlanır.
Bu kontroller gelecekteki build, disk tüketimi veya ağ/süreç değişimlerinin başarısını
garanti etmez; gerçek backup/build/migration/smoke özellikle çalıştırılmaz.

## Operator workflow (only after blockers below are resolved)

1. Save work and close VS Code Remote/Cline and other editor sessions yourself.
   Nothing in these scripts kills tooling. Check that their processes actually exit.
2. Open ordinary SSH and run `free -h`.
3. Launch exactly once:

   ```bash
   sudo bash /opt/sosyospark/app/infrastructure/scripts/run-production-deploy.sh --start
   ```

4. The launcher prints the exact private timestamped log and follow command.
   To follow the latest deployment from a new SSH connection:

   ```bash
   sudo bash -c 'log=$(find /opt/sosyospark/deploy-logs -maxdepth 1 -type f -name "sosyospark-deploy-*.jsonl" -printf "%f\n" | LC_ALL=C sort | tail -n 1); test -n "$log" && exec tail -F -- "/opt/sosyospark/deploy-logs/$log"'
   ```

The system manager owns a transient **service**, not a session scope. No --user,
--pipe, --wait, nohup, background shell, editor connection, or SSH stdin is used.
SSH/editor disconnect does not terminate deployment. Host reboot, SIGKILL, OOM or
manual unit termination are not disconnects and cannot guarantee recovery.
`--collect` removes completed transient unit metadata, not logs or releases.
Automatic service restart is disabled: never automatically retry migration.

Default invocation / `--dry-run` prints a plan and performs no deployment operations.
No production transient service was started during preparation.

## Güncel onay ve smoke sözleşmesi (v2)

Bu bölüm aşağıdaki eski v1 onay gereksinimlerinin yerini alır. 0055 uyumluluk
kararı kullanıcı tarafından PASS olarak verilmiştir; yeni provenance beyanı yoktur.
`/opt/sosyospark/first-deploy-approval.json` ve
`/opt/sosyospark/admin-users-smoke.py` root:root / 0600 olmalıdır.
Onay 24 saat geçerlidir; SQL, journal, smoke, deployment Python/shell araçları,
systemd şablonları ve mevcut baseline politikasının bütün kaynak fingerprint'i
doğrulanır. Dosya değişikliği onayı geçersiz kılar; onay otomatik yenilenmez.

Detached servis SSH environment'ını miras almaz. Operatör deploy öncesinde
`/opt/sosyospark/admin-users-smoke-input.json` dosyasını root:root / 0600 olarak
güvenli biçimde sağlamalıdır. Zorunlu alan `ADMIN_SMOKE_SESSION_TOKEN`:
mevcut admin oturum cookie'sinin yalnız token değeri. Password veya payment
credential kullanılmaz. Bu secret dosyası onay dosyasından ayrıdır; repoya/loga
konmaz. Eksikse launcher servis başlatmadan reddeder. Görev bu dosyayı üretmez.
Manuel smoke kullanımında environment veya gizli terminal girdisi desteklenir.

Opsiyonel alanlar: `DESIGNATED_TARGET_USER_ID`, `TARGET_SMOKE_SESSION_TOKEN`,
`DESIGNATED_TARGET_DISPOSABLE="true"`,
`DESIGNATED_TARGET_NO_PAYMENT_HISTORY="true"`. Son alan operatör beyanıdır;
script ödeme geçmişini otomatik araştırmaz. Tamamı yoksa mutation atlanır.
Hedef adminin kendisi, destek hesabı veya ayrıcalıklı hesap olamaz.
Yalnız tek designated sistem mesajı gönderilir; kendi mesajı okundu yapılır ve
bağlı bildirim doğrulanır. Audit/mesaj/bildirim kalıcıdır; silme API'si yoktur.
Timeout sonrası kör yeniden gönderim yapılmaz; operatör hedef inbox'ını kontrol eder.
Premium/ban/badge/post mutation'ları hedef verilse de kasıtlı olarak atlanır.

Zorunlu GET kontrolleri ve kimliksiz POST authorization kontrolleri başarısızsa
FAIL / exit 1. POST authorization kontrolleri boş gövde ve cookiesiz istemciyle
401 bekler; admin kimliğiyle mutation probe yapılmaz. Admin premium plans GET
yazma yapan servis çağırdığı için kullanılmaz; settings GET kullanılır.
Post yoksa boş/son sayfa sözleşmesi doğrulanır; veri üretip sayfa zorlanmaz.
Read-only başarılı, designated mutation atlanmışsa PARTIAL / exit 10 kabul edilir
ve runner `admin_smoke_safe_skip` olayı yazar. Seçilen designated mesaj kapsamı da
başarılıysa PASS / exit 0. PASS bütün mutation türlerinin test edildiği anlamına gelmez.
Gerçek FAIL mevcut application rollback'i tetikler; otomatik DB rollback yoktur.

Runner hâlâ **0054 uygulanmış / yalnız 0055 pending** koşulunu arar. Önceden ayrı
migration apply edilmemelidir. 2816 MiB RAM guard değişmemiştir. Onay geçerliliği,
admin credential ve mevcut host/resource gate'leri gerçek deploy önkoşullarıdır.

Statik/mock test: `python3 -B -m unittest discover -s /opt/sosyospark/app/infrastructure/deployment -p 'test_*.py'`.

## Eski v1 sözleşmesi — tarihsel, artık uygulanmaz

`/opt/sosyospark/first-deploy-approval.json` must be a root-owned regular file mode
0600, created only after real review. It must contain true booleans:

- `schema_0055_old_new_compatible`
- `pending_jobs_compatible`
- `runtime_disk_coherent`
- `source_frozen`
- `first_systemd_install`
- `safe_admin_accounts_and_cleanup_reviewed`

It also requires `expires_unix` (future, at most 24 hours),
`runtime_source_sha256` (the `detached.fingerprint()` digest), `smoke_sha256`
(SHA-256 of the reviewed smoke script), `service_starts` (exact systemctl show
ExecMainStartTimestamp output in API/Worker/Web order), and `worker_identity`
(JSON list from deploy.worker_sample for the legacy app).
No generator that blindly approves these claims is provided.
The digest binds old compiled runtime, dependencies, source and deployment code;
it does NOT prove what running Node processes loaded. That needs operator evidence.
Review old compiled API/Worker/shared code, new consumers, nullable purchase ledger
IDs, admin grants, pending jobs, and old worker operation after 0055. If uncertain,
do not issue approval; design drain/quiescence separately.

`/opt/sosyospark/admin-users-smoke.py` must be an independently reviewed root-owned
0600 Python executable script (invoked through Python, executable bit unnecessary).
It must use only designated safe accounts, validate authenticated list/detail/posts
pagination, messaging/read/unread, badges, sanction/ban and premium availability,
and clean up only its own test data in finally blocks. Exit nonzero on failure.
No transactions, preserved iyzico-history edits, real jobs or lasting test data.
Credentials must be read privately by that script, never arguments or logs.
This task cannot invent safe credentials/accounts or assert those smoke results.
An absent script/approval blocks launch; a failed review check blocks before baseline.

Existing canonical releases/backup directories, offline pnpm store, service layouts
and healthy Docker probes for sosyospark-postgres/redis/minio must be available.
A missing container healthcheck fails closed, rather than equating running with healthy.
These host prerequisites were not exercised against production in this task.

## Flow and failure policy

One deployment lock encloses resource/dependency checks, review, baseline, env,
backup, independent snapshot, frozen/offline install and serial limited builds,
seal, exact migration precondition, apply/verify, pointers, overrides and cutover.
Baseline capture reuses the held lock instead of taking it recursively.
No production artifacts are built or overwritten. The unchanged build launcher
rechecks RAM immediately before its own transient build service.

Limits require 2816 MiB available; CPUQuota 100%; MemoryHigh 1920 MiB;
MemoryMax 2048 MiB; build swap 0; Node heap 1536 MiB; Nice 15; idle I/O;
serial shared/API/Worker/Web builds; Next workers 1. The parent orchestrator is
not given a build timeout that could kill it before application recovery finishes.

Migration requires exact journal history through 0054, only 0055 pending, and
identical staged/legacy SQL hashes. Actual migration command is exactly:

```bash
cd /opt/sosyospark/app
./infrastructure/scripts/run-with-env.sh pnpm --dir packages/database db:migrate
```

Initial pointers all select baseline before overrides are installed/reloaded;
then current atomically selects the new sealed release. API -> Worker -> Web
restart serially. API/Web checks include cgroup, Node cwd, listening PID, invocation,
restart count and a ten-second stability window. Worker uses existing bounded
invocation-scoped readiness/process checks, never queue-writing health scripts.
Public HTTPS and authenticated smoke must pass before successful.json is written.

RAM failure writes only lock/log bookkeeping; no baseline/env/backup/build/DB or
runtime changes. Pre-migration failures can retain staged files, baseline, shared
env and backup, but do not migrate, switch or restart production. Migration errors
are CRITICAL; no application switch and NEVER automatic database rollback.
Post-switch failure restores/validates API, Worker and Web on the same old release.
Database remains migrated. Partial override installation attempts baseline recovery;
failure is CRITICAL, not a claim of healthy rollback. No releases/backups are deleted.

## Logging and validation

Logs contain UTC time, phase, START/PASS/FAIL/CRITICAL, release ID, numeric RAM/load
and backup size. Child stdout/stderr, exceptions, environment and arbitrary fields
are never copied into the deployment log. Raw build logs are deliberately suppressed;
the combined offline/serial-build/seal phase reports success/failure, not compiler
diagnostics or individual package timings. Exact backup filename is recorded in
the orchestrator's production-gate.json/successful.json after migration; before
that, the retained timestamped dump can be inspected by an operator.
Use the final deployment PASS event, not launcher exit zero, to identify success.

The public HTTPS check requires a verified HTTPS connection and a final HTTP
200 response. It makes at most three GET attempts, allowing 10 seconds per
transfer and waiting one then two seconds between transient transport failures.
Certificate errors, invalid probe reports and unexpected HTTP statuses stop the
check immediately. Each public_https_attempt records only the attempt number,
exit code, status and cumulative DNS, connection, TLS, first byte and total
times in milliseconds. A zero timing may indicate a stage that was never reached.
The second host resource probe also uses the existing 180-second CPU load wait.
Memory, disk, cgroup and build lock requirements still apply.

Safe tests:

```bash
bash -n /opt/sosyospark/app/infrastructure/scripts/run-production-deploy.sh
bash /opt/sosyospark/app/infrastructure/scripts/run-production-deploy.sh --dry-run
cd /opt/sosyospark/app/infrastructure/deployment
python3 -B -m unittest test_detached test_deploy test_release
```

Tests mock systemd launch (no actual detached unit), resources, migrations and
services. Filesystem rollback simulations use /tmp. They do not establish schema
compatibility, live baseline coherence or authenticated production smoke readiness.
