# SosyoSpark hesap kapatma ve bildirim kontrolü

## Yayın sırası

1. Güncel veritabanı yedeğini ve geri yükleme planını doğrulayın. Hukuki dayanağı ve saklama takvimini onaylatın. Kullanıcı talebinden yönetici kararına kadar geçen süreyi ayrıca takip edin.
2. Birleştirilmiş sürümün CI doğrulaması başarılı olduktan sonra mevcut sunucu yayın aracıyla 0104 ve 0105 geçişlerini, API ve web sürümünü yayımlayın. Eski mobil istemciler çalışmaya devam eder. Sunucu güncellenmeden yeni istemcide kapatma ekranı çalışmaz.
3. Android bildirim kontrolünü yapın. Aşağıdaki komutlar sunucuda ilgili kaynak ağacının kökünde çalıştırılır.

```sh
sudo python3 infrastructure/scripts/android-push.py
```

Bu komut FCM kimlik doğrulaması ve doğrulama amaçlı gönderim kontrolü yapar. Bildirim göndermez. Geçerli cihaz ve kuyruk sayılarını gösterir.

```sh
sudo python3 infrastructure/scripts/android-push.py --apply
```

Bu komut üretim ortamındaki üç FCM değişkenini düzenler. Değişiklikten önce yalnız root erişimli yedek alır ve API hizmetini yeniden başlatır. Sağlık kontrolü başarısızsa önceki ayarları geri yüklemeyi dener. Anahtarı telefona veya kaynak paketine koymayın. Eski mobil giriş kurulumunu tekrar çalıştırmayın.

4. İmzalı Android güncellemesini başarılı CI kaydına bağlı paketle Windows üzerinde üretin. Play dahili test kanalında güncelleyin. Kullanıcının telefonunda oturum açıp bildirim izni verin. Gerekiyorsa **Telefon bildirimlerini etkinleştir** düğmesini kullanın. İlk komutta `PUSH_ENABLED=True` ve en az bir etkin cihaz beklenir. Mesajlar ve etkinlikler kanallarının sesini kontrol edin.
5. İkinci bir hesaptan mesaj, arkadaşlık isteği ve yorum gönderin. Uygulama açıkken, arka plandayken ve son uygulamalardan kapatılmışken deneyin. Zorla durdurulmuş uygulamayı tekrar açın. Kuyrukta `sent` olması FCM kabulünü gösterir. Teslimatı telefondan kontrol edin. Bildirime veya **Görüntüle** düğmesine dokununca ilgili gelen istek açılmalıdır. Web sekmesine bir kez tıklayıp yeni bildirim sesini kontrol edin.

## Hesap kapatma

- Üye webde **Ayarlar → Hesap**, Android'de **Ayarlar → Hesabımı kapat** yolundan neden, şifre ve onayla talep oluşturur. Bekleyen talebi geri çekebilir.
- Süper yönetici **Kullanıcılar → Hesap kapatma talepleri** bölümünden reddeder veya onaylar. Kendi başvurusunu karara bağlayamaz. Onay kullanıcıyı devre dışı bırakır, oturumları, yönetim yetkilerini ve cihaz kayıtlarını iptal eder.
- Talep alındığında 30 günlük yanıt süresi başlar. Bu süre bir bekleme süresi değildir. Süper yöneticiler yeni talep, son hafta, son 24 saat ve süre aşımı uyarılarını sistem mesajlarında görür. Süre aşımı kararı otomatik olarak vermez. Süreyi kaçırmamak için talepleri her gün kontrol edin.
- Onay anında hesap kapatılır. Silme işlemi ilk dakikalık görevde başlar. Etkin yasal saklama kararı işlemi erteler. Gönderilen mesajların içeriği, profil tanımlayıcıları, kimlik doğrulama kayıtları ve gönderiler temizlenir. Mali kayıtlar ve denetim izi korunur. İlişkileri korumak için devre dışı, rastgele adlandırılmış kullanıcı satırı ve silinmiş içerik işaretleri kalır. Karşı tarafın kendi mesajları korunur.
- Yasal saklama kapsamındaki alıcıya gönderilmiş özel mesajların gerekli kopyaları süre sonuna kadar ayrı tabloda tutulur. Süre sonunda erişim kesilir ve görev kopyaları temizler. Eski yedekler, harici günlükler ve indirilen dosyalar kendi saklama planına tabidir. Geri yüklemede daha önce silinen kayıtların tekrar açılmasını önleyin.
- API günlüklerinde `CLOSURE_CLEANUP_FAILED` veya `CLOSURE_MEDIA_RETRY` varsa görev ve nesne depolamayı kontrol edin. Medya silme hatasında anahtar 15 dakika sonra yeniden denenir.

## Özel mesaj ve dosya erişimi

- Şikâyet ayrıntısında yetkili süper yönetici yalnızca şikâyet edilen kayıtlı mesajı görür. Erişim `report.dm_read` olarak kaydedilir. Önceden yok edilmiş metin geri getirilemez.
- Kullanıcı ayrıntısında yalnızca geçerli bir resmî talep kapsamında dosya numarası, kapsam, Türkiye saatiyle başlangıç ve bitiş tarihleri ve yönetici şifresiyle indirin. Profil güncel durumdur. Mesaj aralığı iki gün dahil en çok 366 gündür. 10.000 mesajı aşan sonuçta aralığı daraltın.
- JSON metin içerir. Dosyanın SHA-256 değeri, erişen yönetici, hedef, kapsam, dosya numarası ve zaman bilgileri denetim kaydına eklenir. Dosyayı yetkili alıcıya güvenli yöntemle iletin. Uygulama kendiliğinden kimseye göndermez.
- Aynı bölümden dosya numarası, hukuki dayanak, kapsam, şifre ve bitiş tarihiyle yasal saklama kararı eklenir. Son gün Türkiye saatiyle gün sonuna kadar geçerlidir. Mevcut kararı uzatmak için süre dolmadan yeni karar ekleyin.

## Başvurunun sonuçlandırılması

- Yönetici kararını ve gerekli işlemleri başvurunun alınmasından itibaren mümkün olan en kısa sürede ve en geç 30 gün içinde tamamlayın. Yasal saklama kararı bu başvuru süresini uzatmaz. Onay için son dakikayı beklemeyin. Kullanıcı geri çekmediyse başvurunun geliş tarihini koruyun.
- Kullanıcı hesabını kapatmak ile yasal dayanağı devam eden kayıtları saklamak ayrı işlemlerdir. Yalnızca belirli bir kayda ilişkin saklama zorunluluğu için hesap genelinde saklama kararı kullanmayın. Gereken sınırlı kayıtları hukuki dayanağı ve süresi belgelenmiş, erişimi kısıtlı arşivde ayrı yönetin. Bu arşivlerin ve yedeklerin imha takvimi operatöre aittir. Sistem mali kayıtları kendiliğinden silmez.
- İlgili kişiye gerekçeli kararı doğrulanmış bir kanaldan yazılı veya elektronik olarak iletin. Kimlik ve içerik gerekliliklerini Başvuru Tebliği madde 6 kapsamında doğrulayın. Saklanan veri kategorilerini, dayanağı ve süreyi açıkça belirtin. Başlatılan bir işlemi tamamlanmış gibi bildirmeyin. Panel harici yazışmanın kayıt numarasını ister. Üçüncü kişilere bildirim gerekiyorsa işlemin sonucunu takip edin ve kayıt numarasını girin. Aktarım yoksa bunu belirtin. Yazışmanın kendisini ve hassas kimlik bilgilerini referans alanına girmeyin.
- Hesap temizliği, nesne silme ve korunan mesaj kopyalarının imhası ayrı işlem kayıtlarına yazılır. Bu kayıtlar üç yıldan önce silinemez. Daha uzun saklamanın gerekli olup olmadığını düzenli değerlendirin. Uygulama veritabanı dışında bulunan arşivler, kullanıcıya yanıtın teslimi ve üçüncü kişilerin fiilen imha yapması ayrıca doğrulanmalıdır.
- [Silme, yok etme ve anonim hale getirme yönetmeliği](https://www.kvkk.gov.tr/Icerik/5441/KISISEL-VERILERIN-SILINMESI-YOK-EDILMESI-VEYA-ANONIM-HALE-GETIRILMESI-HAKKINDA-YONETMELIK) madde 7 ve 12 ile [Kurumun başvuruya yanıt usulü duyurusunu](https://www.kvkk.gov.tr/Icerik/9024/ilgili-kisilerin-basvurularina-verilecek-cevabin-bildirim-usulune-iliskin-kamuoyu-duyurusu) esas alın. Yayından önce veri envanterini, mali kayıt sürelerini, yedekleri ve saklama dayanaklarını hukuk danışmanıyla inceleyin.
