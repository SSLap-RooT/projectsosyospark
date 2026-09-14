# Günlük release birleştirmesi — 14 Eylül 2026

Production kurulumu veya deploy yetkisi değildir. Kurulu launcher değiştirilmedi.

## Kaynak envanteri

Yerel origin/main `ddd2a48af2dfa2a219fa02e5caf8590d0f7f67c4`; fetch SSH publickey
hatası verdi, anonim Actions API 404 döndü. Fresh main/green CI doğrulanmadı.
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

Gerekli credential: root:root 0600 `/var/lib/sosyospark-deploy/github-token`;
repository Contents ve Actions read. Bu task token oluşturmadı/kurmadı. Token
argv/loga yazılmaz, unprivileged Git child private environment'ında bulunur.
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
integration. Deployment Python testleri eklendi. GitHub run geçmişi doğrulanamadı.
CI artifact yayınlamıyor. Next standalone değil; API_INTERNAL_URL rewrite build'de
üretiliyor. API/Worker tsc dist, ortak config/contracts/database/ui ve pnpm workspace
layout gerekiyor. API @node-rs/argon2 native dependency içeriyor. Web production
build release env'ini, CI test env'ini kullanıyor. Validation build deploy edilmez.
Source-build backend korundu; CI quality gates production'da yeniden kurulmadı.
Resource policy: 2816 MiB, load<=CPU, disk>=8 GiB, MemoryHigh1536M/Max2048M,
Node heap1280 MiB, serial build. Development süreçleri otomatik öldürülmez.

## Gerçek açıklar

1. Credential yok: fresh-main, canlı exact-CI/fetch ve push doğrulanamadı.
2. PR/CI/main merge ve ayrı launcher kurulumu yapılmadı. Kurulu komut eski arayüz.
3. Authenticated smoke mevcut session girdisine bağlı; geçerliliği production
   request ile sınanmadı. Readiness/public ingress/auth smoke ayrıdır.
4. Mevcut sequential API/Worker restart korundu. Generation-stop/drain protokolü
   eklenmedi; queue/schema semantic compatibility otomatik kanıtlanmış sayılmaz.
   Eski production-gate schema compatibility alanı ve rollout recovery ayrıca
   incelenmeli; bu garanti tamamlanmadı.
5. Credential/fetch/stage/start bütününün canlı happy-path entegrasyonu yapılmadı.
   Helper testleri uçtan uca certification değildir. Launch-pending crash recovery
   otomatik değildir; belirsiz durumda fail-closed durur.

## Doğrulama

İzole namespace/chroot runner host /opt, /run, /root, credential ve ağ erişimini
kapatır. Migration SQL, scripts ve fixture kullanıcı yalnız sandbox'a kopyalanır.
Log: `/tmp/sosyospark-release-regression.log`.

Gelecek normal akış (engeller giderildikten sonra):

```text
FEATURE → PR → GITHUB CI → MERGE MAIN
→ sudo sosyospark-deploy release → DEPLOY onayı
→ detached deploy → sudo sosyospark-deploy status → SUCCESS / açık FAIL
```
