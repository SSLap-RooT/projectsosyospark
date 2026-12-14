# İlgi alanıyla serbest paylaşım — 16 Ekim 2026

- Günlük varsayılan toplam hak standart üyede **3**, aktif premium üyede **6** gönderidir. Kota ilgi alanı başına değil kullanıcı başınadır; etkinlik paylaşımı kotasından bağımsızdır.
- Süper Admin, **Yönetim → Premium limitleri** bölümündeki standart/premium günlük serbest paylaşım alanlarından iki değeri bağımsız değiştirebilir. İzin verilen aralık 0–1000; 0 bu üyelik türünün serbest paylaşımını kapatır. Değişiklik geçmiş gönderi sayısını sıfırlamaz; sonraki uygunluk ve paylaşım isteğinde uygulanır. Değişiklik denetim kaydına alınır.
- Aktif, başlangıç zamanı gelmiş ve bitiş zamanı geçmemiş premium abonelik premium kotası kullanır; süresi dolan üyelik standart kotaya döner.
- Günlük sayaç UTC gece yarısında yenilenir. Mevcut sayaç davranışı korunur: gün içinde oluşturulmuş, halen yayımlanmış ilgi alanı gönderileri sayılır. Eşzamanlı gönderiler kullanıcı bazlı transaction/advisory lock ile sınırlandırılır.
- Kullanıcı yalnız profilinde seçili ve aktif ilgi alanlarından biriyle gönderi oluşturabilir. Gönderi kartında seçilen ilgi alanının adı gösterilir.
- Varsayılan olarak gönderiyi okumak ve etkileşim kurmak için ilgili ilgi alanını takip etmek gerekir. Gönderi sahibinin ve yetkili moderatörlerin erişimi korunur.
- Arkadaşlar, ilgi alanını takip etmeseler de arkadaşlara özel ve tüm üyelere açık kişisel gönderileri her ilden görebilir. Aynı şehir gönderileri için aynı ilde olmak veya paylaşımda doğrudan etiketlenmiş olmak gerekir. Yalnız profilde gösterilen içerikler arkadaş akışına girmez.
- Yazarın aynı ildeki bir üyeden gönderide bahsetmesi, o üyeye doğrudan erişim sağlar. Bu istisna arkadaş olmayan kişinin akışını değiştirmez. Yorumlardaki etiketler gönderi erişimi vermez.
- Yazar arkadaşlara özel kişisel gönderiyi onay adımıyla tüm üyelere açabilir. Bu gönderiyi bütün illerdeki oturum açmış üyeler ilgi alanından bağımsız olarak okuyabilir. Anonim önizleme kapalı kalır.
- Engelleme ve grup erişim kuralları korunur. Oturum gerektiren API yanıtları ortak PWA önbelleğine alınmaz.
- `0077_interest_post_limits.sql` ileri yönlü migration'ı iki ayarı 3/6 başlangıç değeriyle ekler. Üretimde uygulanması bu geliştirme görevinin kapsamı değildir.

Bu belge yeni kuralın kapsamıdır; deploy veya CI başarısı beyanı değildir. Etiket görünümü kullanıcı tarafından onaylandı; commit/push/PR hazırlığı ayrıca yetkilendirildi. Deploy kapsam dışıdır.
