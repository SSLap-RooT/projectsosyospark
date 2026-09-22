# Preflight sonrası orchestration hatası — 22 Eylül 2026

## Kanıt ve kök neden

- Attempt: `20260922T181215Z-240267b6`.
- Onaylı kaynak: `4285566376be382717a07c4349f28d2855c44c7d`.
- Current: `/opt/sosyospark/releases/20260921T144420Z-3511abfa3d44/app`.
- Private attempt logunda son başarılı olay `non_mutating_preflight`; backup
  başlamadan `orchestration_failed`. `cutover=false`, `migration_applied=NO`.
- Onaylı staging içindeki `controlled.py`, `deploy.py`, `detached.py` ve
  `change_detection.py` bytes'ı hem approval manifest hash'leriyle hem kaynakla
  eşleşti. Deployed ve candidate manifest fingerprint'leri doğrulandı.
- Yalnız metadata okuyan `FirstProduction.release_policy(old)` çağrısı gerçek
  manifestlerle şu exception'ı yeniden üretti:
  `ValueError: CHANGE_CLASSIFICATION_UNKNOWN: unclassified source path`.
- Kod yolu: `deploy.workflow` → `FirstProduction.release_policy` →
  `change_detection.classify`. 108 değişen dosyanın 39'u `apps/api/src/` veya
  `packages/contracts/src/` altındaydı; sınıflandırıcıda bu sınırlar yoktu.
  Karma deltada infrastructure değişikliği bulunması bunu kurtarmıyordu:
  sınıflandırıcı tüm dosyaları denetliyor ve bilinmeyen dosyada duruyordu.
- Sınıflandırma `phase()` dışında olduğundan gerçek hata kodu yalnız genel
  orchestration hatası olarak raporlanmıştı; orijinal traceback saklanmamıştı.
  Kök neden tespiti yeni bir deploy denemesi değil, aynı girdilerle salt-okunur
  deterministik kod yolu tekrarına dayanır.

## Kalıcı düzeltme

`apps/api/`, `apps/worker/`, `packages/contracts/`, `packages/config/` ve
`packages/test-utils/` açıkça `APPLICATION_CHANGE` olarak sınıflandırılır.
Bu sınıf mevcut tam politikayı kullanır: backup doğrulaması, migration plan/apply
ve doğrulaması, configure, API/worker/web doğrulaması ve zorunlu smoke'lar.
Bu belge bunları çalıştırma yetkisi değildir. Yeni sınıf dependency veya DB
değişikliğiyle birleştiğinde daha dar bir politikaya düşmez.

Mevcut workspace tooling ve database config sınırları da açıkça tanımlıdır.
Yalnız iki mevcut kök codegen script'i isimle kabul edilir; genel `scripts/`,
`apps/` veya `packages/` catch-all yoktur. Bilinmeyen yol, bozuk manifest,
fingerprint uyuşmazlığı ve geçersiz provenance yine mutation öncesinde durur.

Sınıflandırma artık `release_classification` fazında çalışır. Sabit allowlist
üzerinden `CHANGE_CLASSIFICATION_UNKNOWN` raporlanır; dosya adı, exception
metni, environment veya child output loglanmaz. Launcher/approval/CI güven
sözleşmesi, snapshot, kaynak mühürleri ve rollback yetkilendirmesi değişmez.

## Regresyon kapsamı

- Gerçek attempt biçimindeki API + contracts + SQL + UI + infrastructure delta.
- Backend/shared paketler, tooling, ekleme/silme/executable-mode değişiklikleri.
- Yeni workspace paketlerinin source-prefix sınıflandırma kapsamı.
- Bilinmeyen ve benzer isimli yolların full-path deltada bile reddedilmesi.
- Gerçek policy/workflow bağlantısının preflight'tan backup sınırına ulaşması.
- Gerçek `execute` hata yolunda atomik sonuç, sabit reason, secret-safe event ve
  backup/prepare/build/migrate/activate/configure/restart yapılmaması.
- Tam application politikasının fake workflow'da bütün zorunlu adımları koruması.

Production deploy, migration, restart, cutover veya DB değişikliği bu incelemenin
parçası değildir. Portable doğrulama yalnız disposable servisleri kullanır;
exact-main CI başarısı host preflight veya production deploy başarısı değildir.
