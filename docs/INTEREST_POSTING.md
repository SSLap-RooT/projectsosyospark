# İlgi alanıyla serbest paylaşım — 16 Ekim 2026

- Günlük varsayılan toplam hak standart üyede **3**, aktif premium üyede **6** gönderidir. Kota ilgi alanı başına değil kullanıcı başınadır; etkinlik paylaşımı kotasından bağımsızdır.
- Süper Admin, **Yönetim → Premium limitleri** bölümündeki standart/premium günlük serbest paylaşım alanlarından iki değeri bağımsız değiştirebilir. İzin verilen aralık 0–1000; 0 bu üyelik türünün serbest paylaşımını kapatır. Değişiklik geçmiş gönderi sayısını sıfırlamaz; sonraki uygunluk ve paylaşım isteğinde uygulanır. Değişiklik denetim kaydına alınır.
- Aktif, başlangıç zamanı gelmiş ve bitiş zamanı geçmemiş premium abonelik premium kotası kullanır; süresi dolan üyelik standart kotaya döner.
- Günlük sayaç UTC gece yarısında yenilenir. Mevcut sayaç davranışı korunur: gün içinde oluşturulmuş, halen yayımlanmış ilgi alanı gönderileri sayılır. Eşzamanlı gönderiler kullanıcı bazlı transaction/advisory lock ile sınırlandırılır.
- Kullanıcı yalnız profilinde seçili ve aktif ilgi alanlarından biriyle gönderi oluşturabilir. Gönderi kartında seçilen ilgi alanının adı gösterilir.
- Okuyucu seçilen ilgi alanını takip etmiyorsa gönderi akışta, profilde ve doğrudan bağlantıda gösterilmez; medya, yorum, beğeni ve diğer etkileşim erişimi de engellenir. Takibi bırakma sonraki erişimde uygulanır. Gönderi sahibi kendi gönderisine erişebilir; yetkili moderasyon erişimi korunur.
- İlgi alanı takibi mevcut şehir/görünürlük ve kullanıcı engelleme koşullarına **ek** şarttır; bu koşulları aşmaz. Authenticated API yanıtları ortak PWA önbelleğine alınmaz.
- `0077_interest_post_limits.sql` ileri yönlü migration'ı iki ayarı 3/6 başlangıç değeriyle ekler. Üretimde uygulanması bu geliştirme görevinin kapsamı değildir.

Bu belge yeni kuralın kapsamıdır; deploy veya CI başarısı beyanı değildir. Etiket görünümü kullanıcı tarafından onaylandı; commit/push/PR hazırlığı ayrıca yetkilendirildi. Deploy kapsam dışıdır.
