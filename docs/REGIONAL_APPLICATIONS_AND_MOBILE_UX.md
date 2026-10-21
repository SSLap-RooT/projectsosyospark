# Bölgesel başvurular ve mobil kullanım

## Bölgesel yönetim yetkisi

İl/ilçe başvurusu tek başına yönetim yetkisi vermez. Yalnız süper admin onayı,
başvuruyu ve topluluk atamasını kaydettiği transaction içinde aynı il/ilçe için
`platform_role_assignments` kaydı oluşturur. İl yöneticisi kendi ilini, ilçe
yöneticisi yalnız atandığı ilçeyi mevcut `ViewerScope` politikalarıyla yönetir.
Grup sözcülüğü yalnız grup üyeliğini etkiler; platform yöneticiliği vermez.
Doğrudan bölgesel atama da yalnız süper admine açıktır. Kendi kendini atama veya
onaylama ve aktif olmayan başvurana bölgesel yetki verme reddedilir. Atama sırasında
süper admin yetkisi veritabanından transaction içinde yeniden kontrol edilir.

Mevcut oturumlar yeniden giriş gerektirmeden sonraki istekte rolü görür. Açık
sayfadaki masaüstü ve mobil yönetim bağlantıları, pencere odağı geri geldiğinde ve
onay bildirimi alındığında önbelleksiz oturum sorgusuyla güncellenir. Bölge değiştirmek
yönetim kapsamını değiştirmez. Yönetim bağlantısını görmek, API yetki kontrolünün
yerine geçmez.

### Daha önce onaylanan başvurular

`0080_regional_application_roles` ileri yönlü veri migration'ı, aktif başvuranın
onaylı başvurusuyla aynı kapsamı ve onaylayanı taşıyan aktif topluluk atamasını
bölgesel yönetim rolüne tamamlar. Onaylayan kişinin halen aktif süper admin olması
gerekir. Geçmişte herhangi bir platform rolü kaydı bulunan hesaplar atlanır; mevcut
atamalar değiştirilmez ve iptal edilmiş platform yetkileri geri açılmaz. Aynı hesap
için birden fazla uygun başvuru varsa il rolü, ardından en yeni atama tercih edilir.
Tekrar çalıştırma yeni kayıt oluşturmaz. Bu koşulları karşılamayan eski başvurular
süper admin tarafından ayrıca değerlendirilmelidir.

Migration bu çalışma sırasında üretimde uygulanmaz; manuel deploy'un normal
migration adımıyla uygulanmalıdır. Yalnız web güncellemesi yeterli değildir:
API, web ve migration birlikte yayınlanmalıdır. Geri dönüşte eski kod şemayı
okuyabilir, ancak eklenen yetkiler veri olarak kalır; otomatik yetki silinmez.

## Mobil kullanım

- Profil avatarı ve kapağı küçültülür. Konum, arkadaş sayısı ve üyelik tarihi
  avatarın yanındaki dar sütun yerine ayrı satırda gösterilir. Profil işlemleri
  kısa etiketlerle ve en az 44 px dokunma alanıyla sunulur.
- Üst çubuktaki Menü; Gruplar, İşletmeler, Kampanyalar, Vitrinim ve Ayarlar'a
  masaüstüyle aynı yerelleştirilmiş adresleri açar. Yetkili kullanıcıya yönetim
  paneli de gösterilir. Menü odağı tutar; Escape, kapat veya bağlantı seçimiyle
  kapanır ve tetikleyiciye odak döner.
- Mobilde mesaj simgesi ve sohbet bağlantıları aynı mesajlaşma bileşenlerini tam
  ekran açar. Arama, önceki mesajlar, okundu bilgisi ve anlık güncellemeler korunur.
  Geri düğmesi sohbet listesine döner. Kapatınca taslak korunur. Klavye açıldığında
  görünür viewport yüksekliği izlenir; arka sayfa kaydırılmaz ve odak panelde tutulur.
  Grup ve sistem mesajlarına Tüm mesajlar bağlantısıyla ulaşılır.

Başvuru oluşturulduktan sonra form referansı korunarak sıfırlanır; başvuru hemen
listeye eklenir ve alındı mesajı gösterilir. Başarısız gönderimde form içeriği korunur.
Başarılı gönderim, takip eden liste yenilemesinin başarısına bağlanmaz.
