# SosyoSpark Ürün Şartnamesi

**Belge sürümü:** 1.0  
**Durum:** Ürün kapsamı donduruldu — teknik mimari henüz dondurulmadı  
**Marka:** SosyoSpark  
**Domain:** `sosyospark.com`  
**Temel referans tema:** Kullanıcı tarafından sağlanan `html(1).zip`  
**Tema arşivi SHA-256:** `13204e094fc8ed97b07d815d1cd94671c096b1aa845aff9440f55bb88032cf00`

---

## 1. Belgenin amacı

Bu belge SosyoSpark'ın ürün kapsamını, kullanıcı rollerini, coğrafi görünürlük kurallarını, sosyal özelliklerini, etkinlik ve ihale sistemini, ödeme ve bakiye kurallarını, moderasyon yaklaşımını, mobil/PWA gereksinimlerini ve aşamalı geliştirme yöntemini tek bir yerde sabitler.

Bu belgedeki kurallar kullanıcıyla yapılan ürün görüşmelerinin son kararlarını temsil eder. Eski proje, eski sunucu, eski GitHub deposu, eski veritabanı, eski migration veya eski backend bu yeni çalışma için kaynak kabul edilmez.

---

## 2. Ürün vizyonu

SosyoSpark, Türkiye'nin bütün il ve ilçelerinde çalışan, kullanıcıların kendi şehirleri içinde arkadaşlık kurabildiği, yerel sosyal içerikleri takip edebildiği, gruplara katılabildiği ve fiziksel etkinliklerde buluşabildiği mobil öncelikli bir sosyal medya platformudur.

Kullanım deneyimi Facebook, VK ve X gibi yaygın sosyal ağlara aşina kullanıcıların zorlanmadan anlayacağı kadar tanıdık; görsel olarak sade, modern ve göz yormayan; işlevsel olarak ise yerel topluluk, etkinlik, işletme ve şehir yönetimi odaklı olacaktır.

Tahmini kullanıcı kitlesinin yaklaşık `%95`'i mobil cihazlardan geleceği için bütün ürün kararlarında mobil deneyim birincil, masaüstü deneyimi ikincil önceliktir.

---

## 3. Marka ve görsel yön

- Ürün adı: **SosyoSpark**
- Ana domain: **sosyospark.com**
- Henüz logo bulunmamaktadır.
- Ana renk kesinleştirilmemiştir.
- Görsel yön sade, modern, erişilebilir ve düşük görsel yorgunluk oluşturacak şekilde tasarlanacaktır.
- Kullanıcı tarafından sağlanan SocialV teması temel görsel referans olacaktır.
- Tema demo verileri, demo marka adı ve gereksiz yönetim bileşenleri ürüne taşınmayacaktır.
- Tema doğrudan statik HTML/jQuery uygulaması olarak kullanılmayacak; modern, sürdürülebilir ve yeniden kullanılabilir uygulama bileşenlerine dönüştürülecektir.
- Plus Jakarta Sans temasının ana yazı karakteridir ve ürün için güçlü adaydır; nihai tasarım sistemi aşamasında doğrulanacaktır.

---

## 4. Tema envanteri — doğrulanmış bilgiler

Sağlanan tema arşivi incelenmiştir.

- Tema: **SocialV 5.2.3**
- Temel yapı: Bootstrap 5 tabanlı responsive HTML tema
- Toplam dosya: `428`
- Toplam HTML sayfası: `89`
- Açılmış tema boyutu: yaklaşık `70 MB`
- Başlıca stil dosyaları:
  - `assets/css/socialv.css`
  - `assets/css/libs.min.css`
  - `assets/css/custom.css`
  - `assets/css/customizer.css`
  - `assets/css/rtl.css`
- Başlıca script yapısı:
  - `assets/js/libs.min.js`
  - `assets/js/app.js`
  - Bootstrap uyumlu tema yardımcıları
  - flatpickr, SweetAlert2, datepicker, masonry, select2, Zuck story bileşeni
- Temada bulunan önemli örnek ekranlar:
  - Sosyal ana akış: `index.html`
  - Profil: `app/profile.html`
  - Profil düzenleme ve gizlilik: `app/profile-edit.html`, `app/privacy-setting.html`
  - Gruplar: `app/group.html`, `app/group-detail.html`
  - Etkinlik detay: `app/event-detail.html`
  - Arkadaş listesi/profili/istekleri
  - Bildirim ekranı
  - Takvim
  - Giriş, kayıt, şifre kurtarma
  - Form, tablo, modal, sekme, kart, uyarı ve yönetim bileşenleri
  - Fiyatlandırma ekranları
  - Admin dashboard örneği
  - Story arayüzü için Zuck bileşeni

Tema, SosyoSpark'ın sosyal ana akışı, profil, arkadaşlık, grup, etkinlik, bildirim ve yönetim ekranları için yeterli görsel temel sağlar. İşletme paneli, ihale sistemi, yerel reklam, cüzdan, ödeme yönetimi ve kapsam bazlı admin ekranları temadaki mevcut bileşenlerden türetilerek özel olarak tasarlanacaktır.

---

## 5. Coğrafi model

### 5.1 Kapsam

- Platform Türkiye'nin bütün illeri ve ilçeleri için çalışacaktır.
- Kullanıcı kayıt sırasında il ve ilçe seçer.
- Kullanıcının varsayılan deneyimi kendi ilçesine aittir.
- Kullanıcı aynı ildeki başka ilçeleri ayrıca gezebilir.
- Kullanıcı normal keşif ve akış deneyiminde başka illerin içeriklerini göremez.

### 5.2 URL yapısı

İl ve ilçe sayfaları okunabilir URL yapısı kullanacaktır:

```text
sosyospark.com/antalya/muratpasa
```

Türkçe karakterler URL slug kurallarına göre normalize edilecektir.

### 5.3 İçerik coğrafyası

Her konuma bağlı içerik aşağıdaki kapsam türlerinden birine sahip olacaktır:

- **İlçe kapsamı:** Yalnız ilgili ilçede görünür.
- **İl kapsamı:** İlin bütün ilçelerinde görünür.

İl geneline açılan etkinlikler ve içerikler o ile bağlı bütün ilçe kullanıcılarına gösterilir.

### 5.4 Görünürlük ve konumun kesişimi

Paylaşımın hedef kitlesi ve coğrafi kapsamı birlikte uygulanır. Hedef kitle seçimi coğrafi sınırı geçersiz kılamaz.

Örnekler:

- “Yalnız arkadaşlar” + “Muratpaşa”: yalnız arkadaş olan ve Muratpaşa kapsamında bulunan uygun kullanıcılar.
- “Herkese açık” + “Antalya geneli”: Antalya'nın tüm ilçelerindeki uygun kullanıcılar.
- “Grup üyeleri” + ilçe kapsamı: yalnız grup üyeleri ve ilgili coğrafi kapsam.

Başka ildeki bir arkadaşın paylaşımı kullanıcının ana akışında görünmez. Kullanıcı arkadaşının profiline doğrudan erişebilir.

### 5.5 İl/ilçe değiştirme

- Kullanıcı il ve ilçesini en fazla `30 günde bir` değiştirebilir.
- Arkadaşlıklar korunur.
- Eski ilin içerikleri yeni ana akışta gösterilmez.
- Değişiklikler denetlenebilir işlem kaydına yazılır.
- Kötüye kullanım ve sık konum değiştirme engellenir.

---

## 6. Hesap modeli ve roller

### 6.1 Tek hesap, çoklu rol

SosyoSpark tek kullanıcı kimliği ve çoklu rol yaklaşımı kullanacaktır. Aynı kişi normal kullanıcı olabilir ve aynı hesap üzerinden bir veya daha fazla işletmeyi yönetebilir.

### 6.2 Roller

- Normal kullanıcı
- İşletme sahibi
- İşletme şube yöneticisi/personeli
- Grup sahibi
- Grup yöneticisi
- Grup moderatörü
- Belediye
- Üniversite
- İlçe yöneticisi
- İl yöneticisi
- Süper admin

### 6.3 Rol atama kuralları

- Grup yöneticisi ayrı kayıt türü değildir.
- Grup sahibi veya yetkili admin bir üyeyi grup yöneticisi/moderatör yapar.
- İl ve ilçe yöneticileri kendileri bu rol için kayıt olamaz.
- İl ve ilçe yöneticisi yetkisi yalnız süper admin tarafından atanır.
- Her yönetim rolü yalnız kendi kapsamındaki verileri yönetebilir.

### 6.4 İşletme ve kurum başvuruları

- İşletmeler kendileri başvurur ve admin onayı bekler.
- İşletme doğrulamasında vergi levhası zorunludur.
- Her şube ayrı işletme profili olarak değerlendirilir ve ayrıca onaylanır.
- Belediye ve üniversite resmi kurum belgesiyle başvurabilir veya destek bölümünden başvuru açabilir.
- Onaylanmamış işletme reklam veremez ve ihaleye katılamaz.

---

## 7. Kimlik, kayıt ve profil kuralları

- İlk kayıt yöntemi e-posta ve şifredir.
- Google ve Apple girişleri daha sonra açılacaktır.
- Google ve Apple sağlayıcı altyapısı başlangıçtan itibaren eklentiye hazır tasarlanmalıdır.
- Admin panelinden sağlayıcı etkinleştirme, gerekli anahtarları güvenli biçimde kaydetme ve devre dışı bırakma mümkün olmalıdır.
- E-posta doğrulaması çekirdek ürün akışları tamamlandıktan sonra, üretim yayını öncesi güvenlik aşamasında zorunlu hâle getirilecektir.
- Ad ve soyad zorunludur.
- Kullanıcı adı benzersizdir.
- Soyad profil üzerinde gizlenebilir.
- Kullanıcı en az 18 yaşında olmalıdır.
- İl ve ilçe profil üzerinde görünür.
- Mahalle, açık adres ve hassas konum herkese gösterilmez.
- Profil varsayılan olarak herkese açıktır.
- Arkadaş listesi görünürlüğü kullanıcı tarafından gizlilik ayarlarından seçilebilir.
- Kullanıcılar arasında özel mesajlaşma bulunmayacaktır.

---

## 8. Sosyal ağ modeli

### 8.1 İlişki modeli

- Normal kullanıcılar arasında karşılıklı arkadaşlık sistemi bulunur.
- İşletmeler ve kurumlar takipçi sistemi kullanır.
- Kullanıcılar işletmeleri ve kurumları takip edebilir.
- Kullanıcılar arasında mesajlaşma bulunmaz.

### 8.2 Ana akış

- Ana akış ilk sürümde kronolojik olacaktır.
- En yeni gönderiler önce gösterilir.
- Algoritmik sıralama ilk sürüm kapsamında değildir.
- Sponsorlu içerikler açık biçimde “Sponsorlu” olarak işaretlenir.
- Akış her zaman kullanıcının il/ilçe kapsamı ve görünürlük kurallarıyla filtrelenir.

### 8.3 Paylaşım türleri

İlk sürüm kapsamında:

- Metin paylaşımı
- Çoklu fotoğraf
- Video
- Anket
- Etkinlik paylaşımı
- Konum bildirimi
- Başkasının gönderisini paylaşma
- Hashtag
- Kullanıcı mention
- Beğeni
- Yorum

### 8.4 Paylaşım hedef kitlesi

Kullanıcı paylaşım sırasında aşağıdaki hedef kitlelerden uygun olanı seçebilir:

- Herkese açık
- Yalnız arkadaşlar
- Yalnız grup üyeleri
- Aynı il kapsamındaki kullanıcılar

Hedef kitle her zaman paylaşımın il veya ilçe kapsamıyla kesişir.

### 8.5 Akış paylaşım hakkı

Şehir akışında gönderi paylaşmak için kullanıcının en az bir gerçek etkinlikte bulunmuş olması gerekir.

- **Katılıyorum** (kayıt / `REGISTERED`) paylaşım hakkı vermez.
- **Buradayım** (kullanıcının etkinlikte bulunduğunu bildirmesi) paylaşım hakkı verir.
- **Doğrulandı** (QR, kod, organizatör veya bilet ile güçlü attendance) paylaşım hakkı verir ve daha güçlü güven sinyalidir.

Yalnızca etkinliğe kayıt olmak, SosyoSpark akışında paylaşım açmaz.

### 8.6 Hikâyeler

- Story/Hikâye ilk sürümde yer alacaktır.
- Geliştirme sırası bakımından sosyal gönderiler, gruplar ve etkinlikler tamamlandıktan sonra ele alınacaktır.
- Tema içindeki Zuck story arayüzü görsel referans olarak değerlendirilecektir.

---

## 9. Gruplar

- Bütün gruplar herkese açıktır.
- Normal kullanıcı grup oluşturabilir.
- Kullanıcının oluşturduğu grup admin onayından geçmeden yayınlanmaz.
- Grup rolleri:
  - Sahip
  - Yönetici
  - Moderatör
  - Üye
- Grup içinde:
  - gönderi,
  - yorum,
  - fotoğraf,
  - etkinlik paylaşımı
  yapılabilir.
- Grup sahibi veya admin, üyeleri grup yöneticisi/moderatör yapabilir.
- Grup yöneticisinin oluşturduğu etkinlik admin onayından geçer.
- Grup içerikleri de il/ilçe coğrafi kurallarına tabidir.

---

## 10. Etkinlik sistemi

### 10.1 Etkinlik oluşturabilenler

- Normal kullanıcı: oluşturabilir, admin onayı gerekir.
- Grup yöneticisi: oluşturabilir, admin onayı gerekir.
- Belediye: oluşturabilir, doğrudan yayınlanır.
- Üniversite: oluşturabilir, doğrudan yayınlanır.
- Admin: oluşturabilir, doğrudan yayınlanır.
- İşletme: etkinlik oluşturamaz.

### 10.2 Ücretsiz ve ücretli etkinlik

- Ücretsiz etkinlikler desteklenir.
- Ücretli etkinliği yalnız admin oluşturabilir.
- Belediye, üniversite, normal kullanıcı ve grup yöneticisinin doğrudan ücretli etkinlik oluşturma yetkisi yoktur.
- Admin ücretli etkinliği bir işletmeyle yaptığı anlaşma doğrultusunda oluşturur.

### 10.3 Kontenjan ve katılım

- Etkinliklerde kontenjan bulunabilir.
- Kontenjan dolduğunda bekleme listesi devreye girer.
- Katılımcı listesi diğer kullanıcılara açıktır.
- Ücretli etkinlik biletini satın alan kullanıcı kendi isteğiyle katılımını iptal edemez.
- Zorunlu iptal hâlleri admin tarafından yönetilir.

Katılım üç doğal seviyede tutulur:

- **Katılıyorum** — etkinliğe kayıt / katılma niyeti. Kişinin etkinlikte bulunduğunu kanıtlamaz.
- **Buradayım** — kullanıcı, attendance penceresi açıkken kendi telefonundan bulunduğu bildirir. Küçük sosyal etkinliklerde (kafe, yürüyüş, oyun gecesi) varsayılan attendance budur; organizatörün tek tek yoklama alması gerekmez.
- **Doğrulandı** — ortak QR/kod, organizatör onayı veya kişisel bilet QR ile güçlü attendance doğrulaması. Doğrulama yöntemi kamuya gösterilmez.

Attendance penceresi sunucu saatine göre yönetilir (etkinlik başlangıcından önce ve bitiminden sonra sınırlı süre). Kullanıcı geçmiş etkinliğe sonradan “Buradayım” diyemez.

### 10.4 Zorunlu iptal

Deprem, ağır hava koşulları, organizatörün/işletmenin yükümlülüğünü yerine getirememesi veya benzeri zorunlu durumlarda admin etkinliği iptal edebilir.

Bu durumda ücret kullanıcıların site bakiyesine iade edilir.

### 10.5 QR bilet ve giriş kontrolü

- Ücretli veya büyük etkinlikte benzersiz kişisel QR bilet üretilebilir.
- QR kod tekil, tahmin edilemez ve tekrar kullanıma karşı korumalı olmalıdır.
- Görevli kişisel bileti okutursa katılım **Doğrulandı** seviyesine yükselir; ikinci tarama duplicate attendance oluşturmaz.
- Küçük etkinliklerde ortak katılım kodu/QR isteğe bağlıdır; varsayılan “Buradayım yeterli”dir.
- Ticket check-in ve attendance yükseltmeleri zaman, aktör ve yöntem ile denetlenebilir kayda alınır. Doğrulama kaynağı iç audit bilgisidir.

### 10.6 İşletme payı ve hakediş

Admin ücretli etkinlikte işletme payını iki yöntemden biriyle tanımlar:

- Yüzde oran
- Sabit tutar

İşletmeye düşen ödeme “ödenecek hakediş” olarak kaydedilir. EFT/havale yapıldıktan sonra admin ödemeyi “ödendi” olarak işaretler. Kalan tutar platform geliri olarak muhasebeleştirilir.

---

## 11. İşletme profilleri ve şubeler

Her şube ayrı işletme profili olarak yönetilir.

### 11.1 Profil alanları

- İşletme adı
- Logo
- Kapak fotoğrafı
- Galeri
- Kısa ve ayrıntılı açıklama
- Telefon
- Google Maps konumu
- Maksimum kapasite
- Otopark
- Wi-Fi
- Engelli erişimi
- Diğer imkânlar
- Menü veya hizmet listesi
- Kampanyalar
- Çalışma saatleri
- Kullanıcı yorumları
- Puanlama

### 11.2 Yönetim

- Bir işletme sahibi birden fazla şubeyi yönetebilir.
- Şubelere personel/yönetici davet edilebilir.
- Davet edilen personelin yetkileri sınırlandırılabilir.
- Vergi levhası ve her şube admin onayından geçer.
- Onay durumları ve belge inceleme geçmişi kaydedilir.

---

## 12. Belediye ve üniversiteler

- Resmi kurum belgesiyle veya destek başvurusu üzerinden doğrulanır.
- Onaylandıktan sonra etkinlik oluşturabilir.
- Etkinlikleri doğrudan yayınlanır.
- İhalelere teklif vermezler.
- İşletme rolü gibi değerlendirilmezler.

---

## 13. İhale sistemi

### 13.1 Kapsam

- İhaleyi yalnız admin açar.
- İhale bir admin etkinliğinin uygun işletmede düzenlenmesi için açılır.
- Yalnız onaylı ve şartları karşılayan işletmeler teklif verebilir.

### 13.2 Uygunluk

İşletme teklif verebilmek için ihalenin zorunlu kriterlerini karşılamalıdır:

- Konum
- Kapasite
- İstenen imkânlar
- Aktif ve onaylı hesap
- Gerekli diğer admin kriterleri

### 13.3 Kapalı teklif

- Teklifler kapalıdır.
- İşletmeler diğer işletmelerin tekliflerini göremez.
- Teklif tutarları, sıralama, teklif sayısı ve rakip bilgileri paylaşılmaz.
- Yetkilendirme hem kullanıcı arayüzünde hem sunucu tarafında uygulanır.

### 13.4 Kazanan seçimi

Admin kazananı manuel seçer. Karar verirken:

- Teklif tutarı
- Kapasite
- Konum
- İmkânlar
- İşletme güvenilirliği
- Geçmiş ihale/etkinlik performansı

değerlendirilebilir.

En yüksek teklif otomatik kazanmaz.

### 13.5 Kazananın ödeme süresi

- Kazanan işletmeye `24 saat` ödeme süresi verilir.
- Ödeme yöntemleri:
  - İşletme bakiyesi
  - EFT/havale
  - PayTR
  - Shopier
- Süre içinde ödeme yapılmazsa:
  - teklif geçersiz olur,
  - ceza kaydı oluşur,
  - admin başka bir teklifi seçebilir.

### 13.6 Yanlış beyan

- İşletmenin kapasite, konum veya imkânlarda yanlış beyanı şikâyet ve kanıtla incelenir.
- Tek şikâyet otomatik kapatma oluşturmaz.
- İnceleme sonucunda uyarı, geçici kısıtlama, ihale yasağı, geçici kapatma veya kalıcı kapatma uygulanabilir.
- İşletmenin itiraz hakkı bulunur.

---

## 14. Bakiye ve ödeme sistemi

### 14.1 Para birimi

- Sistem yalnız Türk lirası (`TL`) ile çalışır.
- `1 TL = 1 TL bakiye` olarak tutulur.
- Finansal kayıtlar kayan nokta sayı ile değil, kuruş bazında tam sayı yaklaşımıyla saklanmalıdır.

### 14.2 Kullanıcı bakiyesi

- Kullanıcılar birbirine bakiye gönderemez.
- Normal kullanıcı bakiyesini banka hesabına çekemez.
- Bakiye süresi dolmaz.
- Kullanım alanları:
  - Ücretli etkinlik bileti
  - Premium üyelik
- Zorunlu etkinlik iptalinde ücret aynı kullanıcı bakiyesine döner.

### 14.3 İşletme bakiyesi

İşletme bakiyesi aşağıdaki alanlarda kullanılabilir:

- Reklam ödemesi
- İhale ödeme yükümlülüğü

Bakiye yetersiz olduğunda PayTR, Shopier veya EFT/havale ile yükleme yapılabilir.

### 14.4 Bakiye yükleme

Desteklenecek yöntemler:

- EFT/havale ve admin onayı
- PayTR
- Shopier

Admin panelinde her ödeme yöntemi ayrı ayrı açılıp kapatılabilir. Admin gerekli sağlayıcı bilgilerini girerek yöntemi etkinleştirebilir.

Ödeme sağlayıcı anahtarları düz metin olarak kullanıcıya veya loglara gösterilmemeli; güvenli biçimde saklanmalıdır.

### 14.5 Ödeme sağlayıcı mimarisi

- PayTR ve Shopier için ortak sağlayıcı arayüzü bulunmalıdır.
- Sağlayıcılar bağımsız açılıp kapatılabilmelidir.
- Callback/webhook işlemleri tekrar çalışmaya dayanıklı olmalıdır.
- Aynı ödeme iki kez bakiyeye yansıtılamamalıdır.
- EFT/havale yüklemeleri admin incelemesi ve onayı gerektirir.

### 14.6 Finansal kayıt güvenliği

- Her bakiye hareketi değiştirilemez muhasebe kaydı üretir.
- Mevcut bakiye yalnız bu hareketlerden türetilir veya tutarlı biçimde güncellenir.
- Admin manuel düzeltmeleri sebep ve işlem kaydı gerektirir.
- Para işlemlerinde idempotency, transaction ve eşzamanlılık kontrolü zorunludur.

---

## 15. Premium üyelik

- Premium üyelik ilk sürümde bulunur.
- Aylık ve yıllık seçenekler desteklenir.
- Avantajlar:
  - Premium rozet
  - Daha fazla grup oluşturma hakkı
  - Daha yüksek medya yükleme limiti
- Fiyatlar admin panelinden değiştirilebilir.
- Grup limitleri admin panelinden değiştirilebilir.
- Medya limitleri admin panelinden değiştirilebilir.
- Premium ödeme kullanıcı bakiyesinden yapılır.
- Akışta haksız algoritmik öne çıkarma premium avantajı değildir.

---

## 16. Reklam sistemi

- **2026-09-22 ürün kararı:** Reklam alanları manuel yönetilir; otomatik reklam satın alma ve paket/ödeme akışı yoktur.
- Reklam başvurusu Yardım bölümündeki iletişim formundan alınır; onaylı işletmenin içeriğini süper admin Reklamlar sayfasından ayarlar.
- Normal ve premium kullanıcı reklam veremez.
- Hedefleme:
  - İl
  - İlçe
- İki reklam alanı vardır. Boş alanlarda “Hemen reklam ver” iletişim bağlantısı yalnız işletme ve kurum hesaplarına gösterilir; normal/premium kullanıcılar yalnız “Reklam Alanı” etiketini görür.
- Bölgeye uygun aktif reklam sayısı ikiyi aşarsa her sayfa yenilemesinde rastgele iki farklı işletme seçilir; aynı işletme iki alanı doldurmaz.
- Yayın aktif/pasif durumu yönetim tarafından değiştirilir.
- Geçmiş kampanya, ödeme ve ledger kayıtları korunur; yeni reklam satın alımı backend’de engellenir.
- Reklamlar açıkça sponsorlu olarak işaretlenir.

### 16.1 Yardım ve sistem iletişimi

- Yardım bölümünde platform kuralları, işleyiş açıklamaları ve iletişim formu bulunur.
- Yardım içeriği herkese açıktır; form gönderimi oturum ve gönderim sınırı gerektirir. Talepleri yalnız süper admin okuyup çözüldü olarak işaretleyebilir.
- Süper admin tüm aktif hesaplara toplu sistem mesajı gönderebilir. Mesaj sistem gelen kutusu ve bildirimlere kalıcı olarak eklenir; e-posta/SMS gönderimi değildir.
- Gönderim açık onay, audit ve idempotency gerektirir; geçmişte alıcı sayısı ve gönderilen içerik gösterilir.

---

## 17. Bildirimler

### 17.1 İlk sürüm

Uygulama içi bildirimler bulunacaktır.

Örnek olaylar:

- Arkadaşlık isteği ve kabul
- Beğeni ve yorum
- Mention
- Grup onayı ve grup hareketleri
- Etkinlik onayı/reddi
- Etkinlik katılımı ve bekleme listesi
- QR bilet
- İhale daveti, teklif durumu ve kazanan seçimi
- Bakiye ve ödeme hareketleri
- Premium durumu
- Reklam onayı/reddi
- Moderasyon ve ceza bildirimleri

### 17.2 Sonraki aşama

Telefon push bildirimleri daha sonra eklenecektir. PWA ve bildirim altyapısı buna uygun tasarlanacaktır.

---

## 18. Moderasyon ve güven

İlk sürümde aşağıdaki sistemler bulunur:

- Gönderi şikâyeti
- Yorum şikâyeti
- Kullanıcı şikâyeti
- Grup şikâyeti
- Etkinlik şikâyeti
- İşletme şikâyeti
- Kullanıcı engelleme
- Kullanıcı sessize alma
- Küfür/spam kontrolü
- Admin uyarısı
- Geçici işlem kısıtlaması
- Geçici hesap kapatma
- Kalıcı hesap kapatma
- İtiraz sistemi
- Admin işlem kayıtları

Ceza basamakları:

1. Uyarı
2. Geçici kısıtlama
3. Geçici hesap kapatma
4. Kalıcı hesap kapatma

Kararlar kanıt, geçmiş ve ihlal ağırlığı değerlendirilerek verilir.

---

## 19. Yönetim kapsamları

### 19.1 Süper admin

- Tüm sistemi yönetir.
- İl ve ilçe yöneticisi atar.
- Sistem ayarlarını, ödeme sağlayıcılarını, fiyatları ve limitleri yönetir.

### 19.2 İl yöneticisi

- Yalnız atandığı il ve o ilin bütün ilçeleri kapsamında yetkilidir.

### 19.3 İlçe yöneticisi

- Yalnız atandığı ilçe kapsamında yetkilidir.

### 19.4 Kapsam güvenliği

- Kapsam kontrolü yalnız arayüzde yapılmaz.
- Her API ve veri sorgusunda sunucu tarafında uygulanır.
- Yetkisiz kapsam erişimi loglanır ve reddedilir.

---

## 20. Dil desteği

- Türkçe
- İngilizce
- Almanca

Arayüz metinleri ilk günden çeviri anahtarlarıyla hazırlanacaktır. Kullanıcı içerikleri otomatik çevrilmeyecektir.

Tarih, saat, para ve sayı biçimleri seçilen dile/yerel ayara uygun gösterilecektir. Finansal temel para birimi TL olarak kalır.

---

## 21. Mobil ve PWA gereksinimleri

### 21.1 Mobil öncelik

- Tasarım `mobile-first` yaklaşımıyla yapılır.
- Ana akış, paylaşım oluşturma, yorum, etkinlik katılımı, QR bilet, bildirim ve profil işlemleri tek elle kullanılabilir olmalıdır.
- Mobil alt navigasyon bulunacaktır.
- Dokunma hedefleri erişilebilir boyutta olacaktır.
- Ekran çentiği ve safe-area alanları desteklenecektir.
- Formlar mobil klavye davranışına göre tasarlanacaktır.
- Yavaş ağlar için skeleton, yükleniyor ve tekrar dene durumları bulunacaktır.

### 21.2 PWA

- Uygulama kurulabilir PWA olacaktır.
- Manifest, ikonlar ve service worker bulunacaktır.
- Çevrimdışıyken uygulama kabuğu açılabilir.
- Daha önce görüntülenen uygun içerikler önbellekten gösterilebilir.
- Çevrimdışı gönderi oluşturma bulunmaz.
- Push bildirim altyapısı sonraki aşama için hazır tutulur.
- Güncelleme geldiğinde kullanıcı güvenli biçimde yeni sürüme yönlendirilir.

### 21.3 Erişilebilirlik

- Klavye navigasyonu
- Yeterli kontrast
- Görsel alt metinleri
- Form label ve hata bağlantıları
- Ekran okuyucuya uygun semantik yapı
- Hareket azaltma tercihi

desteklenecektir.

---

## 22. Güvenlik ve güvenilirlik ilkeleri

Ürün geliştirme sırasında aşağıdaki ilkeler temel gereksinimdir:

- Sunucu tarafı yetkilendirme
- Rol ve coğrafi kapsam kontrolü
- Güvenli oturum yönetimi
- CSRF, XSS, SQL injection ve dosya yükleme saldırılarına karşı koruma
- Rate limiting
- Medya türü ve boyut doğrulaması
- Zararlı dosya taraması için genişletilebilir yapı
- Gizli anahtarların güvenli saklanması
- Hassas belgelerin herkese açık depolamada tutulmaması
- Audit log
- Finansal işlemlerde transaction ve idempotency
- Veritabanı migration disiplini
- Yedekleme ve geri dönüş planı
- Sağlık ve hazır olma kontrolleri
- Hata izleme ve yapılandırılmış loglar
- Kişisel veri minimizasyonu
- Hesap ve veri silme süreçlerine hazırlanmış veri modeli

Kesin güvenlik ürünleri ve altyapı araçları teknik mimari aşamasında seçilecektir.

---

## 23. İlk sürümde bulunmayacaklar veya sonra etkinleşecekler

- Kullanıcılar arası özel mesajlaşma: bulunmayacak
- Google ile giriş: altyapı hazır, sonra açılacak
- Apple ile giriş: altyapı hazır, sonra açılacak
- Telefon push bildirimi: sonra
- Çevrimdışı gönderi oluşturma: bulunmayacak
- Algoritmik ana akış: ilk sürümde yok
- Başka illerde normal içerik keşfi: yok

E-posta doğrulama çekirdek işlevler tamamlandıktan sonra üretim güvenlik aşamasında devreye alınacaktır.

---

## 24. Aşamalı geliştirme planı

Bütün platform tek seferde üretilmeyecektir. Her aşama çalışır bir dikey dilim olarak tamamlanacak ve tarayıcıdan doğrulanmadan sonraki aşamaya geçilmeyecektir.

### Aşama 0 — Şartname ve tema analizi

- Bu ürün şartnamesinin onayı
- Tema ekran/bileşen envanteri
- Tema → SosyoSpark ekran eşleştirmesi
- Teknik mimari seçenekleri
- Risk analizi

### Aşama 1 — Temiz temel ve PWA kabuğu

- Yeni repo iskeleti
- Ortam yönetimi
- Veritabanı temeli
- Tasarım sistemi temeli
- Mobil navigation kabuğu
- PWA manifest ve temel service worker
- Sağlık kontrolleri

### Aşama 2 — Kayıt, giriş, profil ve coğrafya

- E-posta/şifre kayıt ve giriş
- 18+ kontrolü
- İl/ilçe seçimi
- Profil oluşturma ve düzenleme
- Gizlilik ayarları
- Tek hesap çoklu rol temeli
- Test hesapları

### Aşama 3 — Sosyal ana akış

- Gönderi oluşturma
- Metin/fotoğraf/video
- Beğeni/yorum
- Arkadaşlık
- Kronolojik ve coğrafi akış
- Görünürlük kuralları
- Repost, hashtag, mention, anket ve konum

### Aşama 4 — Gruplar

- Grup oluşturma/onay
- Üyelik ve roller
- Grup gönderileri
- Grup moderasyonu

### Aşama 5 — Etkinlikler

- Etkinlik oluşturma/onay
- İl/ilçe kapsamı
- Katılım, kontenjan, bekleme listesi
- Katılımcı listesi
- Ücretsiz etkinlik akışı

### Aşama 6 — İşletme, şube ve kurumlar

- İşletme başvurusu
- Vergi levhası
- Şube yönetimi
- Personel daveti ve yetkileri
- Belediye/üniversite başvurusu
- İşletme ve kurum profilleri

### Aşama 7 — İhale sistemi

- Uygunluk kriterleri
- Kapalı teklif
- Manuel kazanan seçimi
- 24 saat ödeme
- Ceza ve yeniden seçim

### Aşama 8 — Bakiye, ödeme ve ücretli etkinlik

- Kullanıcı/işletme cüzdanı
- EFT/havale
- PayTR ve Shopier adaptörleri
- Ücretli etkinlik
- QR bilet/check-in
- İşletme hakedişleri
- İade akışları

### Aşama 9 — Premium ve reklam

- Aylık/yıllık premium
- Admin ayarlı fiyat ve limitler
- İşletme reklamları
- İl/ilçe hedefleme
- Sabit tarih aralığı ücreti

### Aşama 10 — Moderasyon ve yönetim

- Şikâyetler
- Ceza basamakları
- İtiraz
- İl/ilçe admin kapsamları
- Sistem ayarları
- Audit ekranları

### Aşama 11 — Hikâyeler, i18n ve ürün sertleştirme

- Story
- TR/EN/DE tamamlama
- E-posta doğrulama
- Google/Apple etkinleştirme altyapısının doğrulanması
- Push bildirime hazırlık
- Erişilebilirlik
- Performans
- Güvenlik denetimi
- Yedekleme/geri dönüş testi
- Tam E2E ve kullanıcı kabul testi

---

## 25. Her aşamanın kalite kapısı

Bir aşama tamamlandı sayılmadan önce:

1. İlgili ekranlar mobil ve masaüstünde açılır.
2. İşlev gerçek veritabanı üzerinde çalışır.
3. Yetki ve coğrafi kapsam sunucu tarafında doğrulanır.
4. Başarılı, boş, yükleniyor, hata ve yetkisiz durumları tasarlanır.
5. İlgili kısa unit/integration testleri geçer.
6. Yalnız ilgili kritik kullanıcı akışları için hedefli tarayıcı testi geçer.
7. Kullanıcı tarayıcıdan kontrol eder.
8. Açık hata varken sonraki aşamaya geçilmez.

Tam E2E paketi her küçük değişiklikte değil, ürün sertleştirme aşamasında çalıştırılır.

---

## 26. Değişiklik yönetimi

- Bu belge ürün kararları için tek referans kaynağıdır.
- Yeni kararlar belgeye tarihli değişiklik kaydıyla eklenir.
- Eski karar sessizce değiştirilmez.
- Teknik uygulama ürün kuralını değiştiremez.
- IDE'ye devasa, bütün ürünü tek seferde yaptıran prompt verilmez.
- Her görev yalnız bir aşama veya dar bir dikey dilim içerir.
- Kod tamamlandı ifadesi, çalışan kullanıcı akışıyla doğrulanmadıkça kabul edilmez.

---

## 27. Açık teknik kararlar

Aşağıdakiler ürün sorusu değildir; sonraki teknik mimari aşamasında seçilecektir:

- Uygulama framework'ü ve sürümü
- ORM/veritabanı erişim yöntemi
- Kimlik doğrulama kütüphanesi
- Dosya/medya depolama
- Video işleme yaklaşımı
- Arka plan görevleri ve kuyruk
- Realtime taşıma yöntemi
- Cache
- Loglama ve hata izleme
- CI/CD
- Staging/production topolojisi
- Yedekleme teknolojisi
- Arama motoru

Bu kararlar güncel resmi dokümantasyon, bakım durumu, güvenlik, maliyet, geliştirme hızı ve ölçeklenebilirlik ölçütleriyle karşılaştırılarak alınacaktır.

---

## 28. Kabul notu

Bu şartname ürün kapsamını sabitler. Bir sonraki adım kod yazmak değil; tema ekranlarını SosyoSpark modülleriyle eşleştiren ayrıntılı **Tema ve Ekran Haritası** hazırlamaktır. Ardından teknik mimari seçenekleri değerlendirilip yalnız Aşama 1 başlatılacaktır.
