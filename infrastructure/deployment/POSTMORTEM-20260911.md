# 11 Eylül 2026 deployment postmortem — tamamlanmamış güvenli iyileştirme

## Kanıtlanan baseline kök nedeni

`/opt/sosyospark/app/infrastructure/deployment/baseline.py` içindeki eski
`ignore()` her seviyede `cache` isimli dizinleri dışlıyordu. `copytree` ile birlikte
fingerprint de aynı filtreyi kullandığından Drizzle `cache/core/index.js` hem
kopyadan hem karşılaştırma evreninden çıkarıldı. Seal yalnız mevcut dosyaları
hashledi: eksik dosyayı manifestte beklemiyordu. Node import çözümlemesi yapılmadı.

Legacy dosya mevcut (nlink=3); immutable current dosya mevcut (nlink=1);
baseline dosya yok ve seal envanterinde de yok. Copy `symlinks=True` kullanır,
mutlak iç linkleri göreli yapar; gözlenen hata dış pnpm store linki değil filtre
kaybıdır. Filtre artık dependency ağaçlarını budamaz, Next cache dışlaması yereldir.

## Smoke kanıt sınırı

Kalıcı JSONL 20:42:50 START, 20:42:51 FAIL saklıyor; endpoint/status/exception yok.
Eski script bütün exception ayrıntılarını aynı genel sonuca dönüştürüyor, runner
çıktıyı kalıcı loga taşımıyor. Bu kayıtla exact tarihsel HTTP adımı belirlenemez.
Salt okunur transaction ile mevcut credential bulundu: aktif, revoke edilmemiş,
idle/absolute expiry dolmamış, super_admin. Bu tarihsel request'in geçtiğini
kanıtlamaz; stale-token kök nedeni ilan edilemez.

Mevcut API SessionService authenticated GET sırasında lastSeen/expiry UPDATE
yapabiliyor. Bu nedenle üretimde authenticated HTTP probe ÇALIŞTIRILMADI.
`smoke.production_check` bu uyumsuzluğu `SMOKE_READ_ONLY_UNAVAILABLE` ile
fail-closed durdurur. Gerçek read-only HTTP credential gate henüz hazır değildir.
Yeni HTTP check kodu yalnız mock testlerde çalıştırılır, iki GET contract'ı kontrol
eder. Eski mutation-capable harici script deployment yolundan çıkarılmıştır.

## Rollback değişiklikleri

Mevcut current varsa detached adapter immutable yolu seçer; legacy baseline
aramaz. OLD_CURRENT preflight'ta yakalanır ve cutover öncesi değişmediği kontrol
edilir. Switch previous=OLD_CURRENT yazar. Rollback öncesi seal/dependency tekrar
doğrulanır; başarısızsa pointer veya servis işlemi yapılmadan CRITICAL bildirilir.
Credential/harness/transport hataları başarısız deploy olarak raporlanır ancak
health-check geçmiş yeni release otomatik geri alınmaz. APPLICATION_REGRESSION
rollback yolunu korur. Başarı dosyası infrastructure failure için oluşturulmaz.

## Kalan sınırlar — READY değil

- Gerçek write-free authenticated HTTP endpoint henüz yok; gate kapalıdır.
- Tarihsel smoke endpoint/status kanıtı kaybolmuştur.
- Dependency kontrolü Node VM ile statik ESM importlarını parse/traverse eder;
  kodu evaluate etmez. CJS/dynamic/native tam closure kanıtı değildir. Seal bu
  dosyaları hashler ancak önceden eksik dinamik bağımlılığı kanıtlayamaz.
- Legacy bootstrap yolu silinmedi; tam izolasyonlu runtime doğrulaması hâlâ gerekir.
- Approval kod fingerprint'i değişmiştir; onay otomatik yenilenmedi.
- 0055 applied immutable preflight doğrulanır; dosya hash değişimi hard stop'tur.
  Mevcut immutable adapter yeni migration eklemeyi otomatik onaylamaz.
- Env kontrolü mevcut owner/mode/link sözleşmesidir; tam release-specific env
  schema uyumluluğu henüz ayrı kanıtlanmamıştır.

## Güvenli doğrulama kayıtları

- `/tmp/sosyospark-postmortem-tests.log`
- `/tmp/sosyospark-postmortem-preflight.log`
- `/tmp/sosyospark-credential-diagnostic.log` (yalnız boolean sonuçlar)

Production release dosyaları, current/previous, servis lifecycle, DB verisi ve
0055 değiştirilmedi. Bozuk ve partial baseline artifactleri silinmedi.
