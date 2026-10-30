# Onaylı SosyoSpark tema uyarlaması

Görsel referans, kullanıcının onayladığı `/opt/sosyospark/work/demo` son revizyonudur.
İlk altı ekranlık tasarım taslağının yerini bu demo almıştır. Uygulama mevcut
React/Next.js bileşenleriyle çalışır; SocialV runtime, Bootstrap, jQuery veya demo
verisi gerçek uygulamaya taşınmaz. SosyoSpark logosu korunur.

## Görünüm ve davranış

Açık tema kanvası `#eaf0f7`, kartlar beyaz, ana metin `#233247`, ikincil metin
`#4f6178` ve sınırlar `#dce4ee` olur. Ana mavi `#50b5ff` korunur; mavi düğme
etiketleri son onaylı demodaki koyu renktedir. Önceki düşük kontrastlı taslakla
ilgili kararın ardından kullanıcı daha koyu okunaklı yazıları ve ayrılan yüzeyleri
istemiş, son demoyu bu haliyle onaylamıştır. Koyu tema ayrı yüzey token'larıyla
korunur. Yazı ailesi Plus Jakarta Sans, kart köşeleri 8px, kontrol köşeleri 5px'tir.

`globals.css`, ortak UI stillerini ürün stillerinden önce tek CSS import grafiğinde
yükler; Next bundle sırası tema renklerini ezmez. `design/tokens.css`, `socialv.css`
ve son yüklenen `approved-theme.css`, üye,
ziyaretçi/auth, işletme/kurum ve yönetim kabuklarına ortak görünümü uygular.
Mevcut sayfaların gerçek API, yetki, coğrafya, finans ve gizlilik işleyişi korunur.

- Akıştaki paylaşım kartı seçenekleri pencere içinde açar. Arkadaş/işletme
  etiketleri en az iki karakterden sonra gecikmeli gerçek API aramasıyla gelir;
  seçilenler kaldırılabilir etiketlerdir. Yeni anket oluşturma/voting UI'sı yoktur;
  geçmiş anket verileri silinmez.
- Gönderinin paylaş eylemi Facebook, X, cihaz paylaş menüsü ve bağlantı kopyalama
  sunar. Instagram için cihaz paylaşımı veya bağlantı kopyalama açıklanır; var
  olmayan Instagram share URL'si kullanılmaz. Yeni gönderi ekranı açılmaz.
- Yorumlar gönderiyle aynı kart yüzeyindedir. Emoji paleti imleç konumuna ekler.
  Hikâyeler dokunma, fare sürükleme, yön düğmeleri ve klavyeyle kaydırılır.
- Profilde paylaşım kartı ve Güvenlik kısayolu yoktur. Üyelik tarihi ortadadır;
  rozetler solda mevcut hover/focus bilgilerini korur. Bilgi alanı daha kompakttır.
  Hakkında/Arkadaşlar altında varsa üç ürünlük Vitrin önizlemesi yer alır.
- Vitrine git bağlantısı TR/EN/DE dillerinde ayrı mağaza sayfasını açar: kapak,
  satıcı kimliği, hakkında kartı, ürün araması ve katalog ızgarası. Profilin Vitrin
  sekmesi de korunur. Ürün ayrıntıları temanın katalog yüzeyleriyle düzenlenir.
  Mevcut gerçek mesaj gönderme iletişimi, ürün durumları ve erişim kuralları korunur;
  alışveriş sepeti veya uydurma WhatsApp alıcısı eklenmez.
- Etkinlik keşfi varsayılan olarak takvimle açılır; liste, katıldıklarım, bilet ve
  kişisel takvim işlevleri korunur. Takvim sayılarına hücre kenarlarından boşluk verilir.
- Sosyal pasaport mevcut bordo/altın kitap tasarımı, sayfa çevirme, mobil tek sayfa,
  gizlilik ve anonim paylaşım kurallarıyla korunur.
- İşletmenin mevcut paylaşımlar, hakkında, duyuru, kampanya, menü, olanaklar ve
  galeri sekmeleri korunur. Eklenen gerçek değerlendirme özelliği için
  [etkinlik/işletme değerlendirmeleri](EVENT_BUSINESS_REVIEWS.md) belgesine bakın.
- Profil ve Arkadaşlar yan menüden kaldırılmıştır; kullanıcı menüsündeki ve mobil
  alt çubuktaki ilgili yollar korunur. Üst mesaj ikonu tam mesajlar sayfasına gider;
  sağ alttaki mesaj dock'u ve mevcut grup/kanal sohbet özellikleri devam eder.
- Üst konum bağlantısı Konum ayarlarına gider. Mevcut yönetici onayı ve 30 günlük
  konum değişikliği kuralı değiştirilmez.
- Mobil alt gezinme, safe-area, 44px dokunma alanları ve dar ekranda kaydırılabilir
  sekmeler korunur. Ortak Dialog kapanınca açan kontrole odağı geri getirir.

## Doğrulama ve kaynak sınırları

Tema kaynakları `feat/socialv-theme` dalındaki çalışma ağacındadır. Eski
`/opt/sosyospark/app` ağacındaki kullanıcı dosyaları ve immutable canlı release
kaynakları değiştirilmez. `current` symlink'ine veya çalışan servislere dokunulmaz.
Kullanıcının son izni kaynak düzenleme, commit, PR ve CI'yi kapsar; deploy'u
özellikle hariç tutar.

Hedefli web/API/sözleşme testlerinin ardından tam `pnpm release:ready` kapısı
çalıştırılır. Bu kapı kendi disposable PostgreSQL/Redis/MinIO kaynaklarını kullanır;
production env dosyalarını yüklemez, deploy yapmaz. Sonuçlar commit/PR ile aynı
kaynak kimliğine bağlanmalıdır. PR CI sonucu canonical main deploy yetkisi değildir.

Tarayıcı testleri gerçek bileşenlerin ayrı fixture'ı yanında, 127.0.0.1 üzerindeki
ayrı Next/API örneklerini ve yalnız test hesaplarını kullanır. Ekran görüntüleri
ve özel raporlar `/opt/sosyospark/work/theme-implementation` altında tutulur;
fixture verileri, oturumlar ve ham loglar Git'e veya PR'ye eklenmez. Test sonucu
ve kaynak SHA'sı nihai PR açıklamasında belirtilir.
