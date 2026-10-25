# Yönetim, ilgi alanları ve sosyal pasaport güncellemesi

## Davranış değişiklikleri

1. Sosyal pasaport sayfası çevrilirken hedef sayfa hemen gösterilir; eski sayfa animasyon boyunca kalmaz.
2. Rozet görselleri depolama anahtarından türetilen sürümlü URL kullanır. Görsel değişince URL değişir; pasif rozetlerin görseli yetkili yönetim ucundan önizlenir.
3. Akış paylaşım kartındaki İlgi alanlarım bağlantısı ve günlük hak metni kaldırılmıştır. Paylaşım sınırları ve seçim penceresindeki sınır denetimleri korunur.
4. Yeni gruplar bir platform ilgi kategorisi ve o kategoriden 1–30 ilgi alanı seçer. API, aktif katalog ve aynı kategori koşulunu transaction içinde doğrular. Eski gruplar yalnız tek ve kesin eşleşmede taşınır; belirsiz kayıtlar inceleme bekler. Yönetim özetinden inceleme listesine erişilebilir. Katalog silme, devre dışı bırakma veya kategori taşıma işlemleri etkilenen grupları yeniden incelemeye işaretler.
5. Akıştaki grup, yaklaşan etkinlik ve aktif etkinlik önerileri seçilmiş ilgi alanlarıyla eşleşen içerikleri gösterir. Uygun yerel eşleşme yoksa yerel içerik kullanılır. İl/ilçe sınırları, etkinlik zaman filtreleri, mevcut kart sınırları ve tümünü gör bağlantıları korunur. Etkinlik eşleşmesi kesin kategori slug eşleşmesi, katalogdaki açık etkinlik bağlantıları veya düzenleyen grubun ilgi alanlarından gelir.
6. Denetim kaydı kişi, rol, bölge, tarih, kaynak ve sonuç filtreleriyle genişletilmiştir. Mikro saniye hassasiyetindeki zaman, kimlik ve kaynak birlikte sayfalama sağlar. Süper admin için ayrıca bölgesel yönetici aktiviteleri ekranı vardır.
7. Yönetim uçlarına yapılan yetkili yönetici istekleri kalıcı başlangıç ve sonuç kayıtlarıyla izlenir. Başarılı, reddedilen, hatalı ve sonucu kaydedilemeyen işlemler ayrılır. Görüntüleme istekleri isteğe bağlı filtreyle açılır. Yönetici rolü işlem zamanında saklanır. Eski ve rol bilgisi bulunmayan kayıtlar seçilen kişinin geçmişinde tarihsel rol tahmini yapılmadan gösterilir.
8. Atanmış grup temsilcileri ve il/ilçe yöneticileri başvurulardan ayrı sekmede listelenir. Doğrudan atanmış platform yöneticileri de listelenir. Gerekçeli yetki kaldırma gerçek platform yetkisini aynı transaction içinde kaldırır; hesap silinmez. Grup sahipliği ve atamadan önce var olan yönetici yetkileri korunur. Eski atamalarda grup rolünün kökeni bilinmiyorsa grup içi yetkiyi kaldırmak ayrıca açık seçim gerektirir.
9. Çerez bildirimi oturum açmış kullanıcılar için de gösterilir. Zorunlu oturum/güvenlik ve seçilmiş cihaz tercihleri açıklanır; alt bilgiden tercihler tekrar açılabilir. Harici takip servisi kullanılmadığından olmayan araçlar için onay anahtarları sunulmaz. İleride isteğe bağlı takip servisi eklenirse çalıştırılmadan önce ayrı onay entegrasyonu gerekir.
10. Yönetim özeti öncelikli karar kuyrukları, ilgi inceleme sayıları, son 24 saat işlem/hata sayıları ve yürürlükteki atamalara doğrudan erişim sağlar. Atanmış bölgesel yöneticiden kişi işlem geçmişine geçilebilir.

## Denetim kapsamı ve sınırları

- Özel mesaj içeriği, parola, token, ham dosya ve hassas belge içeriği yeni kayıtlara alınmaz. Metadata pozitif alan listesi ve boyut sınırlarıyla süzülür.
- Kaynak anlık görüntüsü yalnız bilinen güvenli alanlardan ve yöneticinin izinli bölgesinden alınır. Genel istek anlık görüntüleri istek öncesi/sonrası gözlemlerdir; eşzamanlı işlemlerde transaction içindeki alan değişikliği kaydının yerini almaz. Mevcut alan işlemi denetimleri korunur.
- Başlangıç kaydı yazılamazsa yönetim işlemi yürütülmez. İşlem tamamlandıktan sonra sonuç kaydı yazılamazsa başlangıç kaydı görünür kalır ve sonuç bilinmiyor olarak sunulur; başarılı değişiklik başarısızmış gibi tekrarlatılmaz.
- Geçmişte tutulmayan bilgiler geriye dönük üretilmez. Oturum veya origin kontrolünden önce reddedilen istekler yeni yönetici günlüğüne atfedilemez; mevcut güvenlik kayıtlarının kapsamı korunur.
- İstek günlüğü UPDATE/DELETE işlemlerine karşı veritabanında korunur. Üretimde saklama süresi veya geçmiş veri silme işlemi bu güncellemenin kapsamında değildir.

## Veri geçişi

Dağıtımda standart forward-only migration adımı `0082`–`0085` dosyalarını uygular. Önceki migration dosyaları değiştirilmemiştir. Canlıya hazırlık sırasında üretim migrationı veya servis değişikliği yapılmaz. İlgi alanları belirsiz gruplar silinmez; yönetimden kategori ve ilgi alanı seçilerek düzeltilir.
