# Low-level deploy attempt sonucu

Her kabul edilmiş workflow/execute attempt için tek sonuç:
`/opt/sosyospark/deploy-attempts/attempt-<rastgele kimlik>/final-result.json`.
Dizin 0700, dosya 0600; temp → flush/fsync → replace → directory fsync.
Dosya ve dizin açılışları symlink izlemez; hardlink hedef reddedilir.

Sonuçlar: SUCCESS, PREFLIGHT_FAILED, BACKUP_FAILED, BUILD_FAILED,
MIGRATION_FAILED, CUTOVER_FAILED, VALIDATION_FAILED, SMOKE_FAILED,
ROLLBACK_SUCCEEDED, ROLLBACK_FAILED, INTERRUPTED.
Rollback sonucu ayrı alandadır; özgün failure_phase korunur. Policy tarafından
reddedilen rollback `REJECTED`, attempted=false olur; özgün failure sınıfı korunur.
Restart/readiness hataları VALIDATION_FAILED; configure/pointer hataları
CUTOVER_FAILED olarak sınıflanır. Baseline otomatik rollback hedefi olamaz.

Runtime, current işaretçisi ve cgroup içindeki gerçek Node cwd kimliklerinden
ayrı ayrı gözlenir. Release ID ve seal SHA256 tutulur; raw komut/exception/env
çıktısı tutulmaz. Gözlenemeyen kimlik null, gözlem UNAVAILABLE/CHANGED olur;
bu hiçbir zaman başarı sayılmaz. Başarısız validation sonrası geç hazır olan
runtime controller sonucunu değiştirmez. Gözlemler dağıtık atomik snapshot değil,
sınırlı süreli örneklemedir. Migration YES/NO/UNKNOWN: başarısız veya kesilmiş
apply sonrasında salt-okunur ledger gözlemi denenir; belirsizlik NO sayılmaz.

successful.json yalnız migration, cutover, API/Worker/Web, smoke ve son runtime
kontrollerinden sonra atomik yazılır. Historical marker repair yapılmaz.
ALREADY_DEPLOYED=NOT_APPLICABLE: mevcut architecture her prepare için yeni
release oluşturur; commit eşitliğinden güvenli no-op türetilmez. Aynı release
veya mevcut marker tekrar kullanımı mutasyondan önce reddedilir.

SIGTERM/SIGINT kontrollü kesinti kaydedilir; finalizasyon kilit bırakılmadan
çalışır. SIGKILL, process crash, disk doluluğu/I/O arızası veya güvenilir sonuç
dizininin açılamaması halinde durable dosya garantisi teknik olarak yoktur.
CLI parse/root-stage/launcher reddi henüz workflow attempt değildir; dry-run ve
preflight-only sonuç dosyası oluşturmaz. Üretim kurulumu/deploy bu işte yapılmadı.

Uzun build heartbeat ertelendi; subprocess/build semantiği değiştirilmedi.
Testler yalnız geçici filesystem ve simüle servisler kullanır; gerçek DB,
systemd restart veya production pointer değişikliği yapmaz.
