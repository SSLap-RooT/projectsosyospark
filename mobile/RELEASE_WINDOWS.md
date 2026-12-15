# SosyoSpark mobil yayın aracı

Web/sunucu yayını VDS'deki mevcut `sudo /usr/local/sbin/sosyospark-deploy release` komutuyla yapılır. Aşağıdaki Windows aracı sunucuya bağlanmaz, webi deploy etmez ve veritabanında migration çalıştırmaz. AAB'yi bilgisayarında üretir; Play Console'a yükleme ve yayın onayı sende kalır.

## Her mobil değişiklikten sonra

1. Mobil değişikliği PR ile birleştir; `main` CI sonucunun yeşil olmasını bekle.
2. GitHub → Actions → **Mobile source package** → en son başarılı çalışma → **sosyospark-mobile-windows** artifact'ını indir. Bu paket başarılı main CI sonrasında otomatik hazırlanır. Gerekirse aynı ekrandaki **Run workflow** ile `main` için tekrar hazırlanabilir.
3. ZIP içindeki `mobile`, `packages` ve `mobile-source-manifest.json` dosyasını birlikte `C:\ss-final` içine çıkar. Mevcut kaynak dosyalarını değiştir; yerel `google-services.json`, Android önbellekleri ve kullanıcı klasöründeki imzalama anahtarı paketin parçası değildir.
4. Windows **PowerShell** içinde şu tek komutu çalıştır:

```powershell
& "C:\ss-final\mobile\Publish-Mobile.ps1"
```

Sürüm adını, Play'deki son sürüm kodunu ve imzalama parolasını sorar. Son sürüm kodu aynı bilgisayarda saklanır; sonraki çalıştırmalarda Enter yeterlidir. Başka bilgisayara geçersen Play Console'daki en yüksek kodu gir. Yeni kod hem kayıtlı koddan hem girilen koddan büyük seçilir; başarısız bir derlemenin kodu da tekrar kullanılmaz.

Varsayılan Auto modu kabul eksikleri varsa test adayı için devam onayı ister; üretim kabulünü tamamlanmış saymaz. Başarılı sonuçta `mobile\artifacts` klasörü açılır. **`...-candidate.aab`** test adayıdır; üretim kabulü tamamlandıysa **`...-production.aab`** üretilir. İlgili `.aab` dosyasını Play Console'daki uygun test/yayın sürümüne yükle. Yanındaki JSON, kaynak commit'i, SHA256 özeti, upload sertifikası ve yapılan teknik kontrollerin kaydıdır; Play'e bu JSON yüklenmez.

## Mevcut adayın test derlemesi

Bu uygulamada tüm özellikler, cihaz testleri ve Play politikası kabulü henüz tamamlanmadı. Açıkça üretim isteyen `Publish-Mobile.ps1 -Target Production` komutu bunlar tamamlanana kadar durur; varsayılan Auto modu test adayı önerir. Kontrolleri tamamlanmış gibi işaretleme. Yalnız imzalı test adayı oluşturmak için:

```powershell
& "C:\ss-final\mobile\Publish-Mobile.ps1" -Target Candidate
```

Bu çıktı **`...-candidate.aab`** adını taşır. İç test için değerlendirilir; üretim yayını veya Google Play onayı anlamına gelmez. Play Console'un istediği hesap/test/politika işlemlerini ayrıca tamamla. AAB doğrudan telefona kurulmaz; Play test kanalı üzerinden test edilir. Mevcut debug APK testi için `Run-NativeReview.ps1` kullanılmaya devam eder.

## İlk kurulum ve korunacak dosyalar

Eski `2feea89` paketindeki ilk derleme `PropertyEscape` ve `PermissionImpliesUnsupportedChromeOsHardware` hatalarında durmuşsa, iki dosyalık onarım paketini aynı köke çıkarıp `mobile\Resume-PlayTest.ps1` çalıştır. Bu araç kaynak manifestini doğrular; yalnız hazır Android projesindeki SDK properties yazımını ve isteğe bağlı kamera donanımı bildirimini düzeltir. Yeni sürüm kodu ayırır, mevcut upload anahtarını kullanır, prebuild veya önbellek silme yapmadan lint ve bundle adımlarını sürdürür. Sonrasında imza, bundletool ve hizalama kontrolleri çalışır. Onarım girdilerinin özetleri AAB'nin JSON kaydına eklenir. Güncel tam kaynak paketinde normal `Publish-Mobile.ps1` kullanılır.

- Windows 10/11, Node.js 22 veya 24, Corepack/pnpm 9.15.9, Android Studio/JDK, SDK platform 37, Build Tools, CMake 3.22.1 ve en az 10 GiB boş alan gerekir. Android araçları VDS'ye kurulmaz.
- Android `google-services.json` dosyası `mobile` klasöründe olmalıdır. Sonraki kaynak ZIP'leri bunu silmez; araç ayrıca kullanıcı profilindeki `.sosyospark` klasöründe istemci kopyasını saklar. Firebase hizmet hesabı özel anahtarı bilgisayar paketine konmaz.
- İlk çalıştırmada upload anahtarı yoksa keytool ile oluşturulur. `%USERPROFILE%\.sosyospark\upload.jks` dosyasını ve parolasını güvenli biçimde yedekle. Bu anahtar yeni sürümlerde korunur. Araç önceki başarılı derlemenin sertifikasını hatırlar ve farklı anahtarla devam etmez.
- Bilgisayar değiştirirken `.sosyospark` klasörünü ve anahtar yedeğini güvenli biçimde taşı. Parola kaynak koduna, komut argümanına, GitHub artifact'ına veya bu sohbete yazılmaz; derleme sırasında process environment üzerinden araçlara iletilir ve sonunda önceki ortam geri yüklenir.
- Ninja/uzun yol kontrolü durdurursa, bir defa yönetici PowerShell'de `C:\ss-final\mobile\scripts\Repair-WindowsNativeBuild.ps1` çalıştır. Bu araç resmi Ninja arşivinin SHA256 özetini denetler, eski SDK dosyasını yedekler, uzun yol desteğini açar ve gerçek uzun yol denemesi yapar. Kendisi uygulama derlemez. Windows yeniden başlatma isterse tamamlayıp yayın komutunu tekrar çalıştır.

Araç kaynak paketi bütünlüğünü, dondurulmuş bağımlılıkları, TypeScript/testleri, Firebase paketini, upload imzasını, gerçek AAB paket/sürüm bilgisini, ELF 16 KB uyumunu ve bundletool'dan üretilen APK'nin ZIP hizalamasını denetler. Gerçek cihaz davranışı, Google Play'in imzaladığı APK'ler ve Play incelemesi ayrıca doğrulanır. Bu araç bunları yapılmış gibi raporlamaz.

## Hangi değişiklikte hangi yayın?

| Değişiklik                                                   | Yapılacak yayın                                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Yalnız web görünümü                                          | Mevcut VDS web/sunucu deploy'u                                                             |
| Mobil düğme rengi, ekran, metin, native bağımlılık veya izin | Windows'ta yeni AAB → Play Console'da yeni sürüm; VDS deploy'u gerekmez                    |
| API veya veritabanı değişikliği                              | Önce eski mobil sürümlerle uyumlu sunucu deploy'u; mobil kod da değiştiyse ayrıca yeni AAB |
| Duyuru/mesaj/etkinlik gibi mevcut API verileri               | İstemcinin desteklediği veri için yeni AAB gerekmez                                        |

Mobil arayüzdeki renk değişikliği web deploy'u ile telefona taşınmaz. Bu projede OTA güncelleme kurulu değildir. Kullanıcı yeni sürümü Google Play'den alır; otomatik güncelleme tercihi ve mağaza dağıtım zamanı etkilidir. Mevcut kullanıcıların uygulaması güncellenene kadar eski sürüm çalışacağından API alanları uyumluluk desteği olmadan kaldırılmaz.

Kaynaklar: [Android sürüm kodları](https://developer.android.com/studio/publish/versioning), [upload/app signing anahtarları](https://developer.android.com/studio/publish/app-signing), [16 KB denetimleri](https://developer.android.com/guide/practices/page-sizes).

## Yeni native ekranlar ve Play satın almaları

Premium ve işletme katılım hakkı satın alma kurulumu için [GOOGLE_PLAY_SETUP_TR.md](GOOGLE_PLAY_SETUP_TR.md) dosyasını izle. Ürünler henüz Console’da tanımlanmadığından satın almalar varsayılan kapalıdır. Yeni kaynakta yerel Android modülü bulunduğu için yalnız JavaScript dosyalarını eski APK üzerine kopyalamak yeterli değildir; yeni AAB derlemesi ve Play test sürümü gerekir.

## Android sürüm sınırı

Önce web ve API dağıtımını tamamla. Yeni Android paketi sunucudaki sürüm kontrolüne ihtiyaç duyar. Dağıtım sonrası `https://sosyospark.com/api/v1/mobile/android-version?versionCode=1` adresi oturum açmadan JSON döndürmelidir.

Süper yönetici olarak **Yönetim → Android güncellemeleri** bölümünden minimum sürüm kodunu belirleyebilirsin. Başlangıç değeri 1’dir. Kodu ancak güncelleme tüm ilgili hesap ve kanallarda indirilebilir olduğunda yükselt. Kademeli dağıtım sürerken veya yalnız iç test kanalında yeni sürüm varken herkesi kilitleme. Play Console’daki sayısal kodu veya `mobile\artifacts\latest-build.json` içindeki `versionCode` değerini kullan. Örneğin 42 girersen 41 ve altındakiler güncellemek zorunda kalır. Hatalı girilen sınırı aynı yerden düşürebilirsin.

Sunucu kontrolünü içermeyen eski paketler bu ayarı okuyamaz. İlk geçiş için Google Play’den elle güncellemek gerekebilir.

## Zorunlu Android güncellemesini deneme

1. Bu kontrolü içeren ilk AAB’yi kapalı test kanalında yayımla. Test hesabınla Google Play’den kur ve uygulamayı aç. Ana ekranda renkli, temalı simgeler açıkken tek renkli logoyu kontrol et. Yeni bir bildirim göndererek durum çubuğundaki simgeyi de doğrula.
2. Aynı kanalda daha yüksek sürüm koduyla ikinci bir AAB yayımla. Test telefonunda otomatik güncellemeyi geçici olarak kapat. Play Store’da **Güncelle** seçeneği görününce eski sürümü aç.
3. Güncelleme ekranından mağazaya git. Güncellemeden geri dönünce uygulama kilitli kalmalı. Kurulum tamamlanınca SosyoSpark’ı yeniden aç. Test sonunda önceki otomatik güncelleme tercihini geri yükle.
4. Güncel sürümü uçak modunda yeniden aç. Sürüm doğrulanamadığı için giriş ve içerik ekranları açılmamalı. Bağlantıyı açıp **Tekrar dene** düğmesine bas.

Uygulama açılışta, ön plana dönüşte ve kullanım sırasında 15 dakikada bir sunucuya ve Google Play’e sorar. İkisinden birinin güncelleme istemesi yeterlidir. Sürüm doğrulanamazsa uygulama kapalı kalır ve 30 saniye sonra tekrar dener. Sunucu sınırı düşürüldüğünde en geç sonraki başarılı kontrolde yeni değer geçerli olur. Google Play’in doğruladığı güncelleme ise o sürümde kilitli kalır. Bir sürümü geri çekersen etkilenen kullanıcılar için daha yüksek kodlu düzeltme yayımla. Geliştirme amaçlı debug derlemeleri bu kontrolü atlar.

[Google Play ile uygulama güncelleme testleri](https://developer.android.com/guide/playcore/in-app-updates/test)
