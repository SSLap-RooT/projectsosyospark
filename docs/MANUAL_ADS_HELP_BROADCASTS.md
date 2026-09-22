# Manuel reklam, Yardım ve toplu sistem mesajları

2026-09-22 ürün talebi. Dal: `feat/manual-ads-help-broadcasts`.

## Kullanım

- `/yonetim/reklamlar`: süper admin onaylı işletmeyi seçer; başlık, metin, il/ilçe kapsamı, isteğe bağlı görsel ve aktif/pasif durumunu düzenler. Görseller mevcut güvenli işleme hattında mobil/masaüstü WebP varyantlarına dönüştürülür.
- İki reklam alanı kullanıcı bölgesindeki aktif reklamlardan rastgele doldurulur. Aynı işletme profili iki alanı doldurmaz. Rastgele seçim önceki yenilemeyle aynı sonucu verebilir; farklı sonuç garantisi değildir. Boş alan herkes için “Hemen reklam ver” bağlantısı gösterir.
- Reklam bağlantısı `/yardim?topic=advertising#contact` adresine gider. Otomatik satın alma, paket seçimi ve ödeme yeni reklamlar için kapalıdır. Eski kampanyalar salt okunur gösterilir; geçmiş ödeme/ledger kayıtları ve ödeme sonuçlarını işleme kodu korunur.
- `/yardim`, `/en/help`, `/de/hilfe`: herkese açık kurallar ve işleyiş açıklamaları. İletişim formu oturum gerektirir, reklam bağlantısından gelindiğinde konu seçilidir. Saatte kullanıcı başına en fazla 5 gönderim kabul edilir.
- `/yonetim/iletisim`: yalnız süper admin talepleri görür ve çözüldü/açık durumunu değiştirir. Yanıt e-posta adresi gösterilir; uygulama içi destek yanıtı veya otomatik e-posta gönderimi yoktur.
- `/yonetim/sistem-mesajlari`: tüm aktif hesaplara başlık ve metin gönderilir; kullanıcı sistem gelen kutusunda ve bildirimlerinde görür. Gönderim için açık onay gerekir. E-posta/SMS gönderilmez.
- Toplu gönderim tek PostgreSQL işlemiyle inbox, bildirim, geçmiş ve audit kayıtlarını oluşturur. Aynı idempotency anahtarıyla tekrar deneme ikinci mesaj üretmez; farklı içerik 409 verir. Farklı yöneticilerin eşzamanlı gönderimi transaction advisory lock ile sıralanır. Kullanıcı başına saatte 10 gönderim isteği sınırı vardır.
- Yönetim ve API cevapları `no-store`; yeni özel veriler PWA cache'e alınmaz. Coğrafi reklam erişimi `ViewerScope` kullanan servis sorgularında korunur.

## Yayına alma

Yeni forward-only migration:
`/opt/sosyospark/app/packages/database/drizzle/0062_manual_ads_support_broadcasts.sql`.

Migration yalnız görev için açılan izole PostgreSQL üzerinde doğrulandı. Canlı veritabanına uygulanmadı; servisler yeniden başlatılmadı, commit/push yapılmadı.

Dağıtım sırasında standart backup ve migration prosedürüyle `pnpm db:migrate` uygulanmalı; ardından API/web birlikte yayınlanmalıdır. Önce süper admin reklam içeriklerini yeni sayfadan kaydetmelidir. Eski ücretli kampanyalar otomatik olarak yeni yayın tablosuna aktarılmaz; ticari durumu operatör tarafından değerlendirilmelidir.

## Doğrulama

- Üretim `pnpm build`, genel `pnpm lint`, `pnpm typecheck`, `pnpm format:check` geçti. Lint/build mevcut ilgisiz dosyalarda uyarılar verdi.
- API birim testleri: 242 geçti.
- Yeni izole PostgreSQL paketi: 8 test geçti; yetki, iletişim, idempotency, rollback, farklı yöneticilerin eşzamanlı gönderimi, rastgele iki reklam, bölgesel erişim ve satın alma engeli.
- Güncellenen reklam/premium ve katılım hakkı entegrasyonları: 19 test geçti; gerçek izole PostgreSQL/Redis/MinIO kullanıldı.
- Hedefli web testleri: reklam, yardım/toplu mesaj, feed ve footer için 22 test; reklam yönetim formu için ayrıca 2 test geçti.
- İlk geniş birim test çalıştırmasında mevcut grup sohbeti testindeki asenkron yükleme beklentisi bir kez başarısız oldu; dosya değiştirilmeden tek başına tekrarında 9/9 geçti. Bu ilk geniş çalıştırma başarılı olarak raporlanmaz.
- Son geniş web çalıştırmasında 274 testten 273'ü geçti; değiştirilmeyen etkinlik ekranındaki odak beklentisi başarısız oldu. İlgili dosyanın bağımsız tekrarında 24/24 geçti. Geniş test paketi bütünüyle yeşil kabul edilmez; iki aralıklı UI test hatası ayrıca izlenmelidir.
- Chromium smoke: Yardım ekranı 390px ve 1440px; yatay taşma, 44px form hedefleri, reklam konusunun seçimi, gönderim ve sayfa hataları kontrol edildi. Browser API yanıtları test fixture'larıydı; canlı API çağrıları engellendi. Gerçek kayıt doğrulaması ayrıca entegrasyonlarda yapıldı.
- Görsel kullanıcı kabulü henüz alınmadı. Yönetim ekranlarının authenticated browser smoke kontrolü yapılmadı.
- Göreve özel PostgreSQL, Redis, MinIO ve yerel web önizleme servisleri doğrulama sonunda durduruldu; Docker volume silinmedi. Canlı servisler değiştirilmedi.

Yeni entegrasyon paketi yalnız `SUPPORT_TEST_DATABASE_URL` tanımlandığında çalışır. Adres `127.0.0.1`, veritabanı `support_task_test`, port canlı PostgreSQL'in `5432` portundan farklı olmalıdır. Değer yoksa suite atlanır; geçersiz hedef verilirse fail-closed davranır. Migration/reset veya üretim verisi temizliği kullanılmaz.

## Bilinçli sınırlar

- İletişim listesi en fazla 100, toplu gönderim geçmişi son 50 kayıt gösterir; bu sürümde sayfalama yoktur.
- Toplu gönderim set-based, senkron DB işlemi kullanır; büyük kullanıcı hacminde outbox/worker ve yük testi ayrıca planlanmalıdır.
- Toplu mesajlar kalıcıdır; açık sekmelere anlık SSE fan-out bu sürüme eklenmedi. Mesajlar/bildirimler tekrar okunduğunda görünür.
- Reklam yönetimi mevcut onaylı işletme ve il/ilçe modelini korur; dış URL veya platform geneli coğrafyasız reklam hedeflemesi eklenmedi.

## PR / CI hazırlığı

Önceki bölümdeki sonuçlar ilk geliştirme doğrulamasıdır; dağıtım yetkisi değildir.
Sonraki PR hazırlığında grup sohbeti testi API'den gelen konu ve mesajı,
etkinlik testi ise odak etkisinin tamamlanmasını bekleyecek şekilde düzeltildi.
Ürün kodu ve beklentiler gevşetilmedi, sabit gecikme veya test retry eklenmedi.
Bu iki dosya ile reklam/yardım testlerinin birlikte çalıştırılmasında 49 test geçti.

Portable release zinciri artık ayrı `support_task_test` veritabanı oluşturur ve
`SUPPORT_TEST_DATABASE_URL` sağlar; yeni sekiz entegrasyon testi CI'da atlanmaz.
Veritabanı diğer suite'lerden ayrıdır; notification rollback hata enjeksiyonu diğer
testlerin verisine uygulanmaz. Runner ortam sözleşmesinin 28 testi geçti.

PR başarısı tek başına deploy yetkisi vermez. Merge sonrasında canonical `main`
commit'inin `push` olayındaki `ci.yml` / `Quality gates` sonucu da doğrulanmalıdır.
Canlı migration, backup ve servis geçişi manuel deploy aracının sorumluluğundadır;
bu hazırlık aşamasında canlı veritabanı değiştirilmez.
