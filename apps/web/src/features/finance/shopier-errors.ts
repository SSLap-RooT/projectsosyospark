export const errors: Record<string, string> = {
  SHOPIER_IN_PROGRESS:
    'Yarım kalan ürün oluşturma işlemini kontrol edin. Kilidi kaldırmak için en az iki dakika bekleyin.',
  SHOPIER_AUTH:
    'Shopier anahtarı kabul etmedi (401). Hesap Yönetimi bölümünden aldığınız kişisel erişim anahtarını kontrol edin.',
  SHOPIER_ORDERS_ACCESS:
    'Shopier siparişlerin okunmasına izin vermedi (403). Sipariş erişimi her iki mod için de gerekli.',
  SHOPIER_ORDER_DETAIL_ACCESS:
    'Shopier sipariş ayrıntısını açmadı (403). Ödeme doğrulanamadığı için hak verilmedi.',
  SHOPIER_PRODUCTS_ACCESS:
    'Shopier ürünleri okumaya izin vermedi (403). Manuel ürün modunu kullanabilirsiniz. Mevcut ayarlar korundu.',
  SHOPIER_WRITE_ACCESS:
    'Shopier ürün oluşturma veya güncelleme izni vermedi (403). Manuel ürün modunu kullanabilirsiniz.',
  SHOPIER_STOCK: 'Shopier’de etkin bir ürünün stoğu tükenmiş. Stoğu kontrol edin.',
  SHOPIER_MODE: 'Ürün yönetim modu bu işleme uygun değil. Güncel ayarları kontrol edin.',
  SHOPIER_STALE: 'Ürün veya fiyat değişmiş. Güncel numarayı ve fiyatı yeniden kontrol edin.',
  SHOPIER_TEST_ORDER:
    'Test siparişi doğrulanamadı. Not SS-TEST, tutar 1,00 TL, ürün tek adet dijital ve ödeme tamamlanmış olmalı.',
  SHOPIER_RESPONSE: 'Shopier beklenen biçimde yanıt vermedi. Lütfen daha sonra yeniden deneyin.',
  SHOPIER_CONNECT: 'Önce Shopier hesabınızı bağlayın.',
  SHOPIER_RATE_LIMIT: 'Shopier istek sınırına ulaşıldı. Daha sonra tekrar deneyin.',
  SHOPIER_PRODUCT:
    'Ürün dijital, TL cinsinden, indirimsiz ve seçeneksiz olmalı. Ürün numarasını kontrol edin.',
  SHOPIER_DUPLICATE: 'Bu ürün zaten başka bir pakete bağlı.',
  SHOPIER_PRICE:
    'Fiyatlar eşleşmiyor. İlk bağlantıda Shopier fiyatını buradaki tutarla aynı yapın. Bağlı üründe fiyatı yeniden eşitleyin.',
  SHOPIER_LINK_REQUIRED:
    'Önce etkin bir ürün bağlayın. Önceki oluşturma yarıda kaldıysa Shopier ürünlerinizi kontrol edin.',
  SHOPIER_ORDER:
    'Sipariş doğrulanamadı. Sipariş notunu, ödeme zamanını, ürünü, adedi ve tutarı kontrol edin.',
  SHOPIER_UNREACHABLE:
    'Shopier yanıt vermedi. Yeni ürün oluşturmadan önce mağazanızı kontrol edin.',
  SHOPIER_REQUEST_FAILED:
    'Shopier işlemi kabul etmedi. Ürün numarasını ve hesap izinlerini kontrol edin.',
};
