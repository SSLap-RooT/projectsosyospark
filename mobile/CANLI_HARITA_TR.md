# Canlı Harita

## Yayın sırası

1. Başarılı ana dal CI çalışmasından sonra sunucu sürümünü mevcut dağıtım aracıyla yayınla. Araç 0111 geçişiyle işletme işaretleri, tercihler ve saatlik yoğunluk aralıkları için üç yeni tablo ekler. 0112 geçişi konum değişikliği taleplerini ekler. Yeni işletme ve şube kaydı için güncel mobil sürümü veya web sitesini kullan.
2. Aynı sürüme ait [Windows paketinden](RELEASE_WINDOWS.md) yeni Android derlemesi al. MapLibre, Expo konum görevi ve izinler derlemeye dahildir. Anahtar gerekmez. Web ekranı eklenmedi.
3. Mağaza yayını öncesi gizlilik bildirimini, veri güvenliği formunu, [arka plan konumu](https://support.google.com/googleplay/android-developer/answer/9799150?hl=tr) ve [ön plan hizmeti](https://support.google.com/googleplay/android-developer/answer/13392821?hl=tr) beyanlarını uygulamayla tutarlı hale getir. İnceleme için uygulama içindeki açıklamayı, izin adımlarını, kilit ekranındaki işlevi ve kapatma yolunu gösteren cihaz kaydını hazırla. Mağaza kararı ayrıca verilir.
4. Önce kapalı testte dene. iOS için ayrıca imzalı derleme, cihaz testi ve mağaza incelemesi gerekir.

## Nasıl kullanılır?

- Alt çubuktaki Harita ile açılır. Profiline üstteki fotoğraftan ulaşabilirsin. Harita zemini [OpenFreeMap](https://openfreemap.org/quick_start/) üzerinden gelir. Sağlayıcı, görüntülenen bölgenin harita isteklerini ve bağlantı IP adresini alır. Yol tarifi seçilirse işletmenin yayınladığı nokta Google Haritalar'a iletilir.
- İşletme yetkilisi panelde **Canlı Harita • İşletme konumu** bölümünde Google Haritalar’dan müşteriye açık girişin koordinatını yapıştırır. Yeni işletme ve şube kaydında bu zorunludur. Eski işletmeler ilk noktayı kendileri onaylar. Sonraki taşıma veya kaldırma taleplerinde eski konum, yetkili ilçe, il ya da süper yönetici onaylayana kadar yayında kalır. Kayıtlı il ve ilçe sınırlarına uyan nokta onaylanınca görünür. Adres metni otomatik olarak işarete dönüşmez. Açık yerler filtresi profilindeki haftalık saatleri kullanır. Noktayı taşımak veya kaldırmak eski yoğun saatleri siler.
- **Bugün** yerel etkinlikleri ilgi eşleşmesine göre öne çıkarır. Noktası bilinmeyenler listede kalır. **Yakınımda** kayıtlı ilçedeki işletmeleri gösterir. Ön plan izni varsa harita açıldığında konumuna odaklanır. Mavi nokta ve mesafeler harita açıkken telefonda güncellenir. Pusula tekrar sana odaklanır. **Hareketli** yalnızca yeterli güncel ölçümü olan yerleri gösterir.
- **Ayarlar → Konum → Canlı Harita ve konum paylaşımı** bölümünde arkadaşları görme başlangıçta açık. Kendi konumunu paylaşma, sayıma katılma ve kilit ekranında güncelleme ayrı ayrı kapalı başlar. Hayalet modu paylaşımı ve sayımı durdurur. Bir üyede tek oturum paylaşabilir.
- Paylaşım izni yaklaşık konumu mevcut ve yeni arkadaşlara açar. Gizlemek istediğin kişileri seç. Müsaitlik bir saat veya paylaşım bitimine kadar görünür. Arkadaşlar listesinden kişileri seç, kendi konumunu bul, ortak buluşma yeri önerilerini aç. Davet mesajları taslak olarak açılır. Her birini kendin gönderirsin.

## Konum izni açıklaması

- Canlı Harita ilk açıldığında, ayarlara girmeden iki konum kullanımını da görebilirsin. **Haritaya geç** düğmesiyle izin vermeden devam edebilirsin. **Konum tercihlerini düzenle** düğmesi yalnızca tercih ekranını açar.
- Pusula mesafeleri cihazda hesaplar. Giriş ekranında il ve ilçe bulma işlemi ise tek konum ölçümünü sunucuya iletir. Bu işlemler arkadaş paylaşımını veya anonim sayımı açmaz.
- Paylaşımı veya sayımı etkinleştirirken iki kullanım amacı, arka plan seçimi ve seçtiğin paylaşım süresi açıklanır. **Vazgeç** mevcut tercihlerini değiştirmez. **İzin ver** ile cihazın izin adımlarına geçersin.

## Fiziksel cihazda kontrol

- İzni reddet, haritayı ve listeyi kontrol et. Açık ve koyu temayı, küçük ekranı, dokunma hedeflerini ve sürüklemeyi dene.
- İki arkadaş hesabıyla süreli paylaşımı aç. İstisnayı, engellemeyi, arkadaşlıktan çıkmayı, oturum kapatmayı ve hayalet modunu dene. Diğer cihazda yenile. Konum eski ölçümlerle tekrar görünmemeli.
- Arka planı ayrıca aç. Android'de sürekli bildirimi kontrol et. Uygulamayı arka plana alıp ekranı 12 dakika kilitle. Yaklaşık konumun güncellendiğini ikinci telefondan kontrol et. İşletim sistemi, pil ayarları veya zayıf GPS ölçümleri geciktirebilir. Uygulamayı zorla durdurmak güncellemeleri kesebilir.
- Test ortamında tek doğrulanmış işletmede beş izinli üyeyle dene. On dakika dolmadan sayı oluşmamalı. Hız, doğruluk, ölçüm aralığı ve yakın başka işletmeler belirsizlik oluşturursa kişi sayılmaz. Yeni sayım izniyle canlı sayı sıfırdan başlayarak gösterilir. Adını ayrıca paylaşanlar aynı il ve ilçedeki üyelere görünür. İstisnalar, engeller ve hayalet modunu kontrol et. Eski sayım izni yeterli değildir. Geçmiş yoğunluk aralıkları 5+, 10+, 20+, 50+ biçimindedir. Son 28 günde aynı saat için en az üç gün veri oluşunca yoğun saatler hesaplanır.
- Sunucu tek API sürecinin geçici belleğini kullanır. Yeniden başlatınca canlı konumlar silinir ve 10 dakika baştan sayılır. Ölçümler 185 saniyede geçersiz olur. Birden fazla API sürecine geçmeden önce ortak, süreli durum deposu gerekir. Sayım tahminidir, fiziksel katılım kanıtı olarak kullanılamaz.
