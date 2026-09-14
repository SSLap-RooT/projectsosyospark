# Tek yönetici uygulaması ve önceki çalışmanın kaydı

## Onaylanan karar — 14 Eylül 2026

Bağımsız ikinci yönetici bulunmadığından kullanıcı, privileged deploy aracı
güncellemelerinde ikinci insan incelemesi şartını **tek yönetici onayı + kayıtlı
teknik doğrulama** ile değiştirdi (`single-operator-recorded-verification-v1`).
Teknik kontroller ve AI incelemesi ikinci insanın bağımsız değerlendirmesine
eşdeğer değildir; bu kayıp ve kalan hata riski açıkça kabul edilmiştir.

Yetkilendirme sınırı: PR ile main'e alınmış exact-SHA başarılı CI, canonical
kaynak/SHA256 doğrulaması, güvenlik açısından önemli farkların kayıtlı incelemesi,
izole test, eski launcher yedeği, root owner/mode/symlink/ACL kontrolü, deployment
lock ve atomik değiştirme zorunludur. State parent yalnız gerektiğinde `0711`
yapılır; hassas alt dosya/dizin izinleri gevşetilmez. Sonuç ve geri alma yolu kaydedilir.
Canonical kurallar:
`/opt/sosyospark/workspace/sosyospark-safe-release/infrastructure/deployment/SECURE-CONTROL-PLANE.md`.

Her araç güncellemesi günlük deployment'tan ayrıdır ve ayrıca açık onay ister;
otomatik self-update yoktur. Günlük akıştaki `canonical-main-exact-ci-operator-v1`
ve interaktif `DEPLOY` onayı korunur. Araç kurulum izni production deploy,
servis restartı, release pointer değişikliği veya DB yazma izni değildir.

Belge değişikliği ve host kurulumu farklı kayıtlardır: belge için commit/push/PR
yetkisi ayrıca gözetilir; host'a yalnız doğrulanmış merged artifact kurulabilir.
Yerel belgeleri değiştirmek yeni bir main commit veya CI başarısı oluşturmaz.

## Önceki partial çalışmanın kaydı

Güncel kaynak: `/opt/sosyospark/workspace/sosyospark-safe-release/infrastructure/deployment/DAILY-RELEASE.md`.

Önceki beş pure-contract testi yalnız kullanılmayan predicate scaffolding'ini
doğruluyordu; gerçek launcher entegrasyonunu kanıtlamıyordu. release_contract.py ve
onun testi actual runtime tarafından kullanılmadığı için kaldırıldı. İzole test
runner korunup gerçek deployment regresyonlarına bağlandı.

Korunan bulgular: Worker reconciliation interval ve queue shutdown aynı şey değildir;
ledger equality semantic schema compatibility kanıtı değildir; health-worker Queue
oluşturabildiği için salt-okunur probe sayılmaz; production/CI build env farklıdır.
Politika bu belgenin eski iddiasından değil kullanıcının sonraki açık kararından gelir.
