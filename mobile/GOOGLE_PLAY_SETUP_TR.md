# Google Play satın alma kurulumu

Paket adı: **`com.sosyospark.app`**. Bu rehber Android uygulaması içindir. Webdeki ödeme sağlayıcısını veya arayüzünü değiştirmez. Mevcut Premium modeliyle aynı süre ekleme davranışı kullanılır: tek seferlik satın alma; otomatik yenilenen abonelik yoktur.

## 1. İlk test sürümünü yükle

Güncel kaynak paketini Windows'ta yeni, kısa bir klasöre çıkar. Kendi `google-services.json` dosyanı `mobile` klasörüne koy; mevcut upload anahtarını koru. PowerShell'de tek satır çalıştır:

```powershell
& "C:\ss-review\mobile\Publish-Mobile.ps1" -Target Candidate
```

Kaynak doğrulaması, bağımlılıklar, TypeScript/testler, imza, Android release lint, AAB ve 16 KB kontrolleri tamamlanmalıdır. Başarılı olursa açılan `artifacts` klasöründeki **candidate.aab** dosyasını Play Console → Test ve yayınlama → Dahili test → Yeni sürüm bölümüne yükle. Yanındaki JSON'u yükleme. Test bağlantısına Google hesabınla katıl ve uygulamayı Play Store'dan kur; kablo gerekmez.

## 2. Ürünleri oluştur

Play Console'da SosyoSpark'ı seç. Gerekirse ödeme/merchant profilini tamamla. Para kazanma → Ürünler → **Tek seferlik ürünler** bölümünden aşağıdaki kimlikleri birebir oluştur:

| Ürün kimliği                  | Verilen hak                                     |
| ----------------------------- | ----------------------------------------------- |
| `sosyospark_premium_monthly`  | Sunucudaki etkin aylık Premium planının süresi  |
| `sosyospark_premium_yearly`   | Sunucudaki etkin yıllık Premium planının süresi |
| `sosyospark_participation_1`  | 1 işletme katılım hakkı                         |
| `sosyospark_participation_3`  | 3 işletme katılım hakkı                         |
| `sosyospark_participation_5`  | 5 işletme katılım hakkı                         |
| `sosyospark_participation_10` | 10 işletme katılım hakkı                        |

Her ürünün satın alma seçeneğinin kimliği **`buy`**, türü normal satın alma olsun. Ürün ve satın alma seçeneğini etkinleştir; satış ülkesini Türkiye, para birimini TRY seç. Kiralama, ön sipariş, ek teklif ve çoklu adet açma. Bu sürüm bunları bilinçli olarak kabul etmez. Ürün kimlikleri oluşturulduktan sonra değiştirilemediğinden yazımlarını kontrol et.

Fiyatları Play Console'da sen belirlersin. Uygulama müşteriye Google Play'in döndürdüğü fiyatı gösterir; sunucu tahsilatı Google siparişinden doğrular. Android fiyatının otomatik olarak web fiyatıyla eşitlenmesi kurulmuş değildir. Mevcut Premium kullanıcıları aynı hesapla haklarını kullanmaya devam eder.

[Google'ın ürün oluşturma rehberi](https://support.google.com/googleplay/android-developer/answer/1153481?hl=en), [satın alma yaşam döngüsü](https://developer.android.com/google/play/billing/lifecycle/one-time).

## 3. Sunucuya Play Developer API yetkisi ver

Google Cloud projesinde **Google Play Android Developer API**'yi etkinleştir. Play işlemleri için ayrı bir hizmet hesabı oluştur. Play Console → Kullanıcılar ve izinler bölümünden bu hizmet hesabının e-posta adresini ekle; yalnız SosyoSpark uygulamasına sipariş/finansal verileri görüntüleme ve siparişleri/abonelikleri yönetme için gereken izinleri ver. Proje yöneticiliği verme. API erişimi menüsü hesabında ayrıca görünüyorsa ilgili Cloud projesini bağla.

Hizmet hesabının JSON özel anahtarını VDS'de uygulama kullanıcısının okuyabildiği, depo ve herkese açık web dizini dışında kalıcı bir konuma yerleştir. Önerilen konum: `/etc/sosyospark/google-play-service-account.json`. Dosya içeriğini sohbete gönderme, Windows kaynak paketine veya Git'e ekleme. `google-services.json` Android istemci dosyasıdır; bu sunucu anahtarının yerine geçmez. FCM hesabının yetkili olması da kendiliğinden Play erişimi sağlamaz.

[Google'ın API yetkilendirme rehberi](https://developers.google.com/android-publisher/getting_started).

## 4. Kontrollü etkinleştir ve test et

Önce bu değişikliğin CI ve migration kontrolleri geçmeli, birleştirilmiş kaynak için manuel sunucu deploy'u tamamlanmalı. Mevcut deploy aracını kullan; doğrudan SQL veya migration reset çalıştırma. Satın almalar varsayılan olarak **kapalıdır**. Sunucuya aşağıdaki yapılandırma uygulandığında açılır:

```dotenv
MOBILE_API_ENABLED=true
MOBILE_PLAY_ENABLED=true
MOBILE_PLAY_TEST_ONLY=true
GOOGLE_PLAY_SERVICE_ACCOUNT_FILE=/etc/sosyospark/google-play-service-account.json
GOOGLE_PLAY_TEST_USER_IDS=<izin-verilen-SosyoSpark-test-kullanicisinin-UUID-degeri>
```

Bunlar örnek değerlerdir; `<...>` metnini gerçek kullanıcı UUID'siyle değiştir. `GOOGLE_PLAY_TEST_USER_IDS`, Play Console lisans test kullanıcılarının e-postalarını değil SosyoSpark hesap kimliklerini içerir. Birden çok UUID virgülle ayrılır. Boş liste lisans testi satın alımlarına hak vermez. Varsayılan `MOBILE_PLAY_TEST_ONLY=true` iken yalnız bu UUID listesindeki SosyoSpark hesapları satın alma ekranına erişebilir. Gerçek satışa ancak kabul testlerinden sonra `MOBILE_PLAY_TEST_ONLY=false` ile açılır; lisans testi hakları yine açık izin listesine tabidir. Mevcut `FINANCE_ENCRYPTION_KEY` değiştirilmez; satın alma makbuzları bu anahtardan türetilen ayrı bir anahtarla şifrelenir. Anahtar yedeğini koru.

Play Console → Ayarlar → Lisans testi bölümüne test Google hesabını ekle; aynı hesabı dahili test listesine de ekle. Play'den kurulan sürümde test ödeme yöntemini görmeden gerçek ödeme yapma. Şunları doğrula:

- Başarılı/iptal/bekleyen ödeme ve bekleyenin uygulama kapandıktan sonra tamamlanması.
- Premium'un hem webde hem mobilde görünmesi; tekrar doğrulamanın süreyi iki kez artırmaması.
- İşletme hak paketlerinin doğru profile eklenmesi; başka hesabın aynı makbuzu kullanamaması.
- Tam iadenin hakları bir kez geri alması, mevcut web satın alımlarını koruması.
- Çıkış/giriş, hesap değişimi ve yeniden açılışta bekleyen satın alımın güvenli toparlanması.

Hak sunucuda kaydedildikten sonra ürün Google tarafında tüketilir; böylece aynı paket yeniden alınabilir. Google erişimi geçici olarak kesilirse tüketim yeniden denenir. Doğrulanmamış veya bekleyen ödeme hak vermez.

## 5. İadeler, işletim ve üretim yayını

Tam iadeler ve iptaller periyodik Google kontrolüyle ele alınır. Harcanmış/ayrılmış işletme hakları için hesap eksiye düşürülmez; borç kaydı oluşur ve sonraki hak alımından veya serbest bırakılan rezervasyondan tahsil edilir. Ayrılmış ihalenin hakları zorla kaldırılmaz. Premium iadesi yalnız kalan süreyi geri alır; daha sonraki web satın alımı korunur.

**Kısmi parasal iadeler otomatik muhasebeleştirilmez.** `STORE_PARTIAL_REFUND_REQUIRES_ACCOUNTING_REVIEW` kaydı incelenerek append-only ledger üzerinde yetkili muhasebe düzeltmesi gerekir. Canlı satış öncesinde bu süreç ve Google komisyon/vergi mutabakatı işletme tarafından hazırlanmalıdır. Otomatik iade taraması geriye dönük 29 gün kontrol eder; bundan uzun kesintide Play siparişleri ayrıca uzlaştırılmalıdır. [Google Orders API](https://developers.google.com/android-publisher/api-ref/rest/v3/orders), [iptal edilen alımlar API'si](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list).

Google Play hizmet bedelleri uygulanabilir; ödeme altyapısı tamamen masrafsız satış anlamına gelmez. Gerçek testler, mağaza gizlilik/veri güvenliği/hesap silme gereklilikleri ve görsel kabul bitmeden üretim kabul bayraklarını değiştirme. [Google Play ödeme kuralları](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en).
