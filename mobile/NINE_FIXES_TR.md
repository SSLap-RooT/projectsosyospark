# Mobil sosyal akış ve web arkadaş gizliliği

Bu sürüm hem web/API yayını hem de yeni bir Android AAB gerektirir. API
eklemeleri eski istemcilerle uyumludur. Arkadaş gizliliği mevcut veritabanı
sütununu kullanır; yeni migration yoktur.

Auth runtime incelemesi: özel oturum profilinin sorgusu ve DTO'su mevcut
`friend_list_visibility` tercihini döndürür. Oturum doğrulaması, token üretimi,
token hash'i, süre sonu ve rol/yetki kararları değişmez. İncelenen derlenmiş
`session.service.js` özeti runtime manifestine bağlanmıştır; token ve süre sonu
dosyalarının özetleri aynıdır. Runtime bağlama ve salt okunur preflight eşdeğerlik
kontrolleri yayın kapısı olarak korunur.

## Yayın sırası

Ana dalın tam CI'ı yeşil olduktan sonra VDS'de mevcut manuel yayın aracıyla:

```bash
sudo /usr/local/sbin/sosyospark-deploy release
```

Sunucu yayını PASS olduktan sonra doğrulanmış Windows kaynak ZIP'inin tamamını
`C:\ss-final` içine çıkarın. Kalıcı anahtarları ve `.sosyospark` klasörünü koruyun.
PowerShell'de:

```powershell
& "C:\ss-final\mobile\Publish-Mobile.ps1" -Target Candidate
```

Yeni AAB'yi Play Console → Test → Dahili test bölümüne yükleyin ve uygulamayı
Play üzerinden güncelleyin. Web/API yayını VDS'de mevcut araçla, Android
derlemesi Windows bilgisayarında yapılır.

## Cihaz ve tarayıcı kontrolü

1. Pasaportu yeniden paylaşırken önizlemede gerçek SosyoSpark logosu görünür.
   Yeni bağlantılarda önizleme sürümü vardır; eski mesajların önizlemeleri
   WhatsApp'ın önbelleğinde kalabilir. Paylaşım onayı ve eski linklerin iptali
   korunur; önizleme resmi kişisel profil verisi içermez.
2. Grup sohbetinde Kanallar ve Üyeler düğmeleri listeyi açar. Kanal değiştirmek
   ilgili sohbeti, üyeye dokunmak profilini açar. Yetkili kişiler kanal oluşturur.
   Üye/kanal bilgileri arka planda güncellenir; yazılan taslak korunur.
3. İlk başarılı girişte bildirim izni, ardından yalnız uygulama kullanılırken
   konum izni sorulur. Kabul ve ret kararları tekrarlanan soru üretmez. İzin
   zaten verilmişse işletim sistemi tekrar sormaz. Bu işlem GPS konumunu okumaz.
4. Etkinlik formunun listelerinde Seç bir yer tutucudur; seçenek listesinde
   tekrarlanan Seç satırları yoktur. Gerçek Tümü/Yok gibi seçenekler korunur.
5. Akış başlığındaki Bir şey paylaş düğmesi yoktur. Mahallem tam genişliktedir;
   alttaki paylaşım sekmesi paylaşım penceresini açmaya devam eder.
6. Arkadaş profilindeki dört eylem iki sütundadır. Onay isteyen işlemler mevcut
   onaylarını ve API yetki kurallarını korur.
7. Beğeni ve kaydetme yerinde güncellenir; hata olursa geri alınır. Yorum ve
   yorum sayısı sunucunun işlem yanıtından eklenir. Akış yeniden yüklenmez.
8. Kalp atışı, mesaj ve bildirim olayları bütün sayfaları yenilemez. Yalnız ilgili
   kart/kaynak sessizce güncellenir. Önceden yüklenen gönderiler, kaydırma konumu
   ve taslaklar korunur; ilk yükleme dışındaki arka plan işlemi yükleme ekranı
   oluşturmaz. İnternet kesintisinde tekrar bağlantı ve hata denetimleri sürer.
9. Beğeni sayısına dokununca Beğenenler açılır; kişiler profillerine bağlanır.
   Liste sayfalıdır. Giriş, gönderi görünürlüğü, coğrafi erişim ve engel kuralları
   API'de uygulanır. Webde de sayı ayrı bir liste açma düğmesidir.
10. Webde başka profilin Tümünü Gör bağlantısı o profilin arkadaşlar sekmesini
    açar; bütün sayfalar o kullanıcı adına göre yüklenir. Ayarlar → Hesap/Profili
    düzenle içinde Arkadaş listesi görünürlüğü Herkes / Arkadaşlarım / Yalnız ben
    olarak kaydedilir. Liste gizliyse diğer kişiler Arkadaş listesi gizli yazısını
    görür; isimler ve Tümünü Gör yoktur. Mobilde aynı ayar kullanılır.

CI ve bileşen testleri fiziksel cihazdaki görsel kabulün yerine geçmez. Bu kaynak
paketi genel üretim kabulü verilmiş bir AAB değildir.
