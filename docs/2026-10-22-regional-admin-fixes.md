# Bölgesel yönetim ve konum düzeltmeleri

## Davranış

- Yöneticinin kendisine yaptırım uygulaması `SANCTION_SELF_FORBIDDEN` ile engellenir. Panel bu nedeni açıkça gösterir. Başka kullanıcılara yaptırım uygulama, bölgesel erişim ve kalıcı kapatmanın süper yöneticiyle sınırlı olması korunur.
- Konum seçim listesi panelin dışına çizilir; ekran ve sanal klavye boyutlarına göre yerleşir. Arama, klavye seçimi ve Escape ile kapatma desteklenir.
- Konum değişikliği talebi ve onayı 30 günlük bekleme kuralını uygular. İlk süre üyelik tarihinden, sonraki süre son onaylanan konum değişikliğinden başlar. Kullanıcı kalan gün sayısını görür.
- İl ve ilçe yöneticileri ev sahipliği menüsüne erişir. Kendi kapsamlarındaki teklif ve kapalı teklif süreçlerini yönetebilir; kapalı teklifler tur kapanmadan açıklanmaz. Global ev sahipliği ayarları süper yöneticide kalır.
- Reklamlar bölgesel yöneticiler için salt okunurdur. Oluşturma, düzenleme, görsel yükleme, silme ve eski kampanya onay uçları yalnız süper yöneticiye açıktır.
- Reklam hedefi işletmeden bağımsız il/ilçe olarak seçilebilir. İl yöneticisi kendi ilinin ve ilçelerinin kayıtlarını, ilçe yöneticisi yalnız kendi ilçesinin kayıtlarını görür.
- Akış ve sağ sütundaki mevcut iki alan sırasıyla il ve ilçe reklamlarını gösterir. Her alanda uygun reklamlardan biri seçilir; ilçe reklamı yoksa il reklamı bu alanı doldurmaz. Mevcut çoklu il reklamları il alanında değerlendirilir.
- Premium menüsü ve doğrudan sayfa erişimi bölgesel yöneticiler için kaldırılır.

## Sürüm gereksinimi

`0081_regional_ads_location_wait.sql` uygulamadan önce standart migration süreciyle uygulanmalıdır. Migration, mevcut işletme reklamlarının bölgesini taşır ve henüz konum değiştirmemiş üyelerin bekleme başlangıcını üyelik tarihine eşitler. Önceki migration dosyaları değiştirilmez. Eski, işletmesiz ve il/ilçe hedefi belirtilmemiş reklamlar için süper yönetici açık bir bölge seçmelidir.

Kaynak değişiklikleri canlıya dağıtılmaz. Tarayıcı önizlemeleri gerçek bileşenler ve örnek verilerle üretildi; kullanıcı 22 Ekim 2026 tarihinde görünümleri onayladı.

## Doğrulama

- Konum, yaptırım, reklam ve ev sahipliği için geçici PostgreSQL/Redis üzerinde 27 entegrasyon testi geçti.
- İlgili arayüzlerde 88 test, paylaşılan sözleşmelerde 174 test geçti. API/web tip kontrolleri ve üretim derlemeleri başarılı. Web derlemesindeki mevcut lint uyarıları engelleyici değil.
- İl/ilçe dışına erişim, kendine yaptırım koruması, ilk ve sonraki 30 gün beklemeleri, reklam yazma yetkileri ve boş ilçe alanı için regresyon kontrolleri.
- Mobil 390×844 ve masaüstü 1280×900 tarayıcı kontrolleri geçti: konum listesi, bekleme uyarısı ve salt okunur reklamlar.

Önizleme çıktıları: `/opt/sosyospark/work/regional-admin-preview/`.
