# Yedi mobil düzeltme: Play dahili test

Bu paket mevcut native uygulamanın yedi düzeltmesini içerir. Web kaynakları,
üretim veritabanı ve sunucu yapılandırması değiştirilmez. Bu değişiklikler için
sunucu deploy'u gerekmez; yeni AAB oluşturup Play dahili test sürümünü güncelleyin.

CI paketinin tamamını mevcut `C:\ss-final` klasörüne çıkarın. Kalıcı yükleme
anahtarını veya `%USERPROFILE%\.sosyospark` klasörünü silmeyin. PowerShell'de:

```powershell
& "C:\ss-final\mobile\Publish-Mobile.ps1" -Target Candidate
```

Scriptin ürettiği AAB'yi Play Console → Test → Dahili test bölümüne yükleyin.
Sürüm kodu önceki yüklemeden büyük olmalıdır; araç bunu kalıcı kayıtla takip eder.
Telefondaki uygulamayı Play'den güncelleyin. USB ve Metro gerekmez.

Açık ve koyu temada kontrol edin:

1. **Bir şey paylaş:** Alt pencere açılır; Haber paylaşımı, Etkinlik paylaşımı ve
   Serbest paylaşım seçenekleri bulunur. İlgi alanını seçip Devam et ile yazmaya
   geçilir. Etkinlik seçiminde etkinlik kotası korunur. Kapatma gönderi oluşturmaz.
2. **Haber:** Haberi oku ekranında içerik ve medya görünür; Kaynağa git düğmesi yoktur.
3. **Akış:** Sayfanın sonuna yaklaşınca eski gönderiler otomatik eklenir. Önceki
   gönderiler korunur, aynı gönderi yinelenmez. Ağ hatasında görünen gönderiler
   kalır ve Tekrar dene sunulur.
4. **Rozetler:** Profil başlığında küçük rozet simgeleri bulunur. Açıklama simgeye
   dokununca görünür; kapatılabilir.
5. **Profil grupları:** Grubun adı, üye sayısı, grup simgesi ve sağ ok aynı satırda
   görünür. Satıra dokunmak ilgili grubu açar.
6. **Sosyal pasaport:** Kapak açılır; kişisel bilgiler, son 12 rozet ve üçer katılımlı
   sayfalar vardır. Önceki/Sonraki düğmeleri ve yatay kaydırma çalışır. Paylaşım
   yalnız açık onayla açılır. Bağlantı mevcut herkese açık web pasaportuna gider;
   giriş yapılmamış tarayıcıda da aynı kitap görünür. Gizli kimlik alanları anonim
   yanıta eklenmez. Paylaşımı kapatmak eski bağlantıyı geçersiz kılar.
7. **Mahalle:** Gönderi ve yanıtlardaki tarih okunur. Destekliyorum seçilince düğme
   mavi olur ve Destekledin yazar; yeniden dokunmak desteği geri çeker. İstek
   başarısız olursa önceki durum ve sayı geri gelir.

Kaynak ve CI kontrolleri fiziksel cihazdaki görsel kabulün yerine geçmez. Bu
paketin Play'deki cihaz kontrolü tamamlanmadan genel üretim kabulü verilmez.
