# Web satışlarını Shopier ile açma

Bu ayarlar yalnızca web sitesindeki katılım hakları ile aylık ve yıllık Premium paketlerini kapsar. Mobil mağaza ürünleri ve fiyatları ayrı yönetilir.

## İlk kurulum

1. Dağıtımdan sonra süper yönetici hesabınızla [Ödeme sağlayıcıları](https://sosyospark.com/yonetim/finans/odeme-saglayicilari) sayfasını açın. Web satışları başlangıçta kapalıdır.
2. Shopier’de Hesap → Hesap güvenliği bölümünde iki aşamalı doğrulamayı etkinleştirin. Hesap menüsünde bir [kişisel erişim anahtarı](https://developer.shopier.com/docs/creating-and-using-pats) oluşturun. Anahtar yalnızca bir kez gösterilir ve tüm mağazanıza erişim sağlayabilir. Kimseyle paylaşmayın. SosyoSpark [ürün okuma ve yazma, sipariş okuma](https://developer.shopier.com/docs/permission-scopes) işlevlerini kullanır (`products:read`, `products:write`, `orders:read`). Anahtarı yalnızca **Shopier bağlantısı** alanına girin. Sunucu okuma erişimini kontrol eder. Yazma izni ilk oluşturma veya fiyat değişikliğinde kullanılır. Anahtar şifrelenerek saklanır. Anahtarı yenilemek satışları durdurur.
3. Bir, üç, beş ve on katılım hakkı için başlangıç fiyatları sırasıyla 100, 300, 500 ve 1.000 TL’dir. Bunlar paket toplamıdır. Premium planlarının güncel fiyatlarını Yönetim → Premium bölümünde kontrol edin.
4. Önce mevcut ürünleri ürün numarasıyla bağlayın. Ürün dijital, TL cinsinden, indirimsiz ve seçeneksiz olmalıdır. Mağaza fiyatı paneldeki tutarla aynı olmalıdır. Her ürün yalnız bir pakete bağlanabilir.
5. **Eksik ürünleri Shopier’de oluştur** seçeneğiyle kalan ürünleri topluca oluşturun. İşlem gerçek mağazada her ürün için ayrı kayıt açar. Yeni ürünler site logosu, özel listeleme ve 9.999 adet stok ile oluşturulur. İşlem kesilirse mağazanızı kontrol edin. Varsa ürünü numarasıyla bağlayın. Oluşmadığından eminseniz iki dakika sonra kilidi kaldırıp yeniden deneyin.
6. Mağazada görseli, ürün açıklamasını, stok ve vergi ayarlarını gözden geçirin. Sipariş notunun kullanılabildiğini ve ek ücret veya kampanya indirimi uygulanmadığını kontrol edin. **Satışları aç** seçeneği yalnızca bağlı ve etkin paketleri açar. Satışları durdurmak yeni ödeme kodu verilmesini durdurur. Mağazadaki ilanları kapatmak için Shopier’i kullanın.

## Fiyat ve teslimat kontrolü

- Fiyatı SosyoSpark panelinden değiştirin. Bağlı üründe mağaza fiyatı tekrar okunup doğrulanınca panel kaydedilir. İletişim kesilirse iki taraftaki fiyatı kontrol edin. **Fiyatı yeniden eşitle** paneldeki tutarı Shopier’e gönderir. Fiyatlar farklıyken yeni ödeme kodu verilmez. Fiyat değişikliği öncesi açık siparişlere dikkat edin.
- Müşteri web sitesinde kod oluşturur ve bir saat içinde Shopier’de tek paketten bir adet alır. Sipariş notunda yalnızca bu kod bulunmalıdır. Kodun bağlı olduğu hesaba teslimat yapılır. Kodu kimseyle paylaşmayın.
- Sunucu son 24 saatte oluşturulmuş bekleyen kodları yaklaşık 30 saniyede bir kontrol eder. Tarayıcı kapandığında da denetim sürer. Webhook kurulumu gerekmez. Ödenmiş siparişin zamanı, kodu, ürünü, adedi, para birimi, tutarı ve iade bilgileri denetlenir. Aynı sipariş veya kod ikinci kez hak vermez.
- İlk satışta hem Shopier siparişini hem hesap hareketini kontrol edin. Bir gecikmede yeniden ödeme istemeyin. **Sipariş doğrulama** bölümünde sipariş numarasını kullanın. Geçerli kodun süresi içinde oluşturulmuş siparişler daha sonra da doğrulanabilir. Eksik veya yanlış kodda otomatik teslimat yapılmaz. Böyle bir siparişi ve teslimattan sonraki iadeleri ayrıca inceleyin. Sonradan yapılan iade, teslim edilmiş hakkı otomatik geri almaz.
