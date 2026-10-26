# İşletme başvurusuna dönüş ve kampanya geçmişi

## Başvuru yaşam döngüsü

- Yeni başvuru, ilk geçerli adımda sunucuya taslak olarak kaydedilir. Sonraki adımlar aynı kaydı günceller; yükleme veya gönderim hatasında yeni bir işletme oluşturulmaz.
- Kullanıcı, İşletmelerim > Yönet veya başvuru ekranındaki devam bağlantısıyla kayıtlı başvurusuna dönebilir. Kaydedilmemiş alanlar ve belgeler tarayıcı depolamasına yazılmaz.
- Taslak, reddedilmiş veya düzeltme istenmiş başvurularda aktif işletmeye özel duyuru araçları yüklenmez. İncelemedeki başvurunun mevcut durumu gösterilir.
- Onaya gönderim, gerekli belge ve logo kontrollerinden sonra işletmeyi ve profillerini tek veritabanı işlemiyle incelemeye taşır. Bir profil güncellemesi başarısız olursa tüm durum ve geçmiş değişiklikleri geri alınır.
- Başarı ekranı yalnız sunucunun `pending_approval` durumunu döndürmesiyle gösterilir. Taslak oluşturulması tek başına onaya gönderim sayılmaz.

## Vitrin ve Premium

- Ürün ekleme ve seçili Premium planının ödeme formu, ortak erişilebilir diyalog bileşeni içinde açılır. Mobilde form içeriği kaydırılabilir; işlem düğmeleri ayrı alanda kalır ve kapanışta odak açan düğmeye döner.
- Vitrin fiyatı mevcut kuruş dönüştürme yardımcısıyla işlenir. Premium fiyatı ve ödeme yetkisi sunucuda kalır; ödeme yönlendirmesi, idempotency ve finansal kayıt kuralları değişmez.

## Geçmiş kampanyalar

- Kampanyalar sayfasında Aktif ve Geçmiş sekmeleri bulunur. API'de `period=active|past` isteğe bağlıdır; verilmezse aktif liste davranışı korunur.
- Geçmiş listesi, onaylanmış ve süresi dolmuş kampanyaları yalnız aktif işletme/profiller için gösterir. İl/ilçe erişimi liste, ayrıntı ve görsel isteklerinde korunur.
- Geçmiş kampanyalarda yeni katılım ve kod üretimi kapalıdır. Önceden alınmış kodlar ve bunların kayıtlı kullanım koşulları değişmez.
- Sıralama ve sayfalama, aktif listede başlangıç tarihi; geçmişte bitiş tarihi ve eşitlik halinde kimlik üzerinden yapılır.

## Doğrulama

Hedefli kontroller; taslağın aynı kimlikle kaydı ve yeniden açılması, gönderim hatası sonrası tekrar deneme, atomik durum geçişi ve yönetim kuyruğu, geçmiş kampanyalarda coğrafi erişim ve kapalı katılım, ödeme isteği ve vitrin fiyat dönüşümünü kapsar. Mobil/masaüstü görsel kontroller gerçek bileşenler ve örnek verilerle yapılır.

Bu değişiklik için yeni migration veya paket sürümü değişikliği gerekmez.
