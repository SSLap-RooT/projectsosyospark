# Web-only deploy sonrası runtime tutarlılığı

## Hata ve düzeltme

Eski `WEB_ONLY` policy, `current` bağlantısını yeni release'e taşıyıp yalnız web
servisini yeniden başlatıyordu. API ve worker eski release'te kalırken
`final_runtime` tüm servislerin yeni release'ten çalışmasını bekliyordu. Sonuç:
arayüz değişikliği görünmesine rağmen deploy başarısız, sonraki deneme de
`seal_inventory_identity_snapshot` aşamasında `release_identity_mismatch`.

Tek `current` ve tek rollback hedefi korunur. `WEB_ONLY` artık API, worker ve web'i
aynı yeni release'e geçirir. İlgisiz backup, migration ve systemd yapılandırma
adımları yine atlanır. Bu işlem sıfır kesinti garantisi değildir. Son runtime
kontrolü gevşetilmez; üç servis de yeni release'te değilse başarı yazılmaz.

## Önceden oluşmuş karma runtime

Snapshot yalnız şu kanıtlar birlikte sağlandığında eski backend runtime'ını
preflight boyunca kabul eder:

- Web, doğrulanmış `current` release'ten çalışır.
- Eski API/worker yalnız kanonik `previous` release'ten çalışabilir. İnaktif,
  bilinmeyen veya üçüncü bir release'teki süreç kabul edilmez.
- İki release'in tam artifact seal'leri ve önceki release'in dependency closure'ı
  doğrulanır; legacy baseline kabul edilmez.
- Current `cutover.json` ve previous `successful.json` kaynak manifestleri ve
  fingerprint'leri geçerlidir; kaynak farkı kesin olarak `WEB_ONLY` olmalıdır.
- API, worker, config, contracts ve database derlenmiş artifact hash'leri iki
  release'te birebir aynıdır.
- Gerçek süreç environment'ı current shared environment ile eşleşir. Pointer,
  seal, provenance, environment, unit ve süreç kimlikleri cutover öncesi tekrar
  kontrol edilir; değişiklik hard stop oluşturur.

Bu geçiş kanıtı eski release'i başarılı ilan etmez, seal yenilemez, süreç
başlatmaz ve veritabanına yazmaz. Sonraki açıkça onaylı deploy tüm servisleri yeni
release'e geçirir. Kanıt eksikse manuel override ile devam edilmez.

## Operatör sırası

1. Düzeltme PR'ını incele, CI ve merge sonrası main CI sonucunu doğrula.
2. Mevcut güvenli kontrol düzlemi üzerinden exact-main candidate ve approval
   gereksinimlerini doğrula; normal read-only preflight'ı çalıştır.
3. Yalnız operatör deploy onayından sonra normal deploy yolunu kullan.
4. Sonuçta `final_runtime` ve deployment `SUCCESS` ile API/worker/web'in aynı yeni
   release'ten çalıştığını doğrula. Yalnız arayüz değişikliğinin görünmesi başarı
   kanıtı değildir.

Bu belge deploy, servis restart, kurulu launcher güncellemesi veya mevcut
approval yenilemesi için yetki vermez. Güvenli giriş noktası ve ayrı onay
gereksinimleri: [SECURE-CONTROL-PLANE.md](SECURE-CONTROL-PLANE.md).

## Regresyon testleri

`bash infrastructure/deployment/test-isolated.sh` host `/opt`, `/run`, secrets ve
ağ erişimi olmadan disposable namespace içinde çalışır. Runtime coherence
testleri gerçek servisleri değil geçici release fixture'ları ve mock süreçleri
kullanır. Kaynak/backend artifact uyuşmazlığı, eksik veya değişmiş provenance,
yanlış süreç origin'i, rollback ve değişmeden kalan final runtime kontrolü
kapsanır. Production üzerinde deploy testi değildir.
