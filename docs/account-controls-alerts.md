# SosyoSpark hesap kapatma ve bildirim kontrolü

## Yayın sırası

1. Güncel veritabanı yedeğini ve geri yükleme planını doğrulayın. Hukuki dayanağı ve saklama takvimini onaylatın. Kullanıcı talebinden yönetici kararına kadar geçen süreyi ayrıca takip edin.
2. Birleştirilmiş sürümün CI doğrulaması başarılı olduktan sonra mevcut sunucu yayın aracıyla 0104 geçişini, API ve web sürümünü yayımlayın. Eski mobil istemciler çalışmaya devam eder. Sunucu güncellenmeden yeni istemcide kapatma ekranı çalışmaz.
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
- Onaydan itibaren 2160 saat sonunda API dakikalık görevle uygun hesapları işler. Etkin yasal saklama kararı işlemi erteler. Gönderilen mesajların içeriği, profil tanımlayıcıları, kimlik doğrulama kayıtları ve gönderiler temizlenir. Mali kayıtlar ve denetim izi korunur. İlişkileri korumak için devre dışı, rastgele adlandırılmış kullanıcı satırı ve silinmiş içerik işaretleri kalır. Karşı tarafın kendi mesajları korunur.
- Yasal saklama kapsamındaki alıcıya gönderilmiş özel mesajların gerekli kopyaları süre sonuna kadar ayrı tabloda tutulur. Süre sonunda erişim kesilir ve görev kopyaları temizler. Eski yedekler, harici günlükler ve indirilen dosyalar kendi saklama planına tabidir. Geri yüklemede daha önce silinen kayıtların tekrar açılmasını önleyin.
- API günlüklerinde `CLOSURE_CLEANUP_FAILED` veya `CLOSURE_MEDIA_RETRY` varsa görev ve nesne depolamayı kontrol edin. Medya silme hatasında anahtar 15 dakika sonra yeniden denenir.

## Özel mesaj ve dosya erişimi

- Şikâyet ayrıntısında yetkili süper yönetici yalnızca şikâyet edilen kayıtlı mesajı görür. Erişim `report.dm_read` olarak kaydedilir. Önceden yok edilmiş metin geri getirilemez.
- Kullanıcı ayrıntısında yalnızca geçerli bir resmî talep kapsamında dosya numarası, kapsam, Türkiye saatiyle başlangıç ve bitiş tarihleri ve yönetici şifresiyle indirin. Profil güncel durumdur. Mesaj aralığı iki gün dahil en çok 366 gündür. 10.000 mesajı aşan sonuçta aralığı daraltın.
- JSON metin içerir. Dosyanın SHA-256 değeri, erişen yönetici, hedef, kapsam, dosya numarası ve zaman bilgileri denetim kaydına eklenir. Dosyayı yetkili alıcıya güvenli yöntemle iletin. Uygulama kendiliğinden kimseye göndermez.
- Aynı bölümden dosya numarası, şifre ve bitiş tarihiyle yasal saklama kararı eklenir. Son gün Türkiye saatiyle gün sonuna kadar geçerlidir. Mevcut kararı uzatmak için süre dolmadan yeni karar ekleyin.
