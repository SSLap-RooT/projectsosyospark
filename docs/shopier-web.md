# Shopier ile web satışı

Süper yönetici hesabıyla [Ödeme sağlayıcıları](https://sosyospark.com/yonetim/finans/odeme-saglayicilari) sayfasını açın. Bu ayarlar web sitesindeki katılım hakkı paketlerini ve Premium üyelikleri kapsar. Mobil mağaza fiyatları ayrı yönetilir.

## Mod seçimi

| İşlem              | Manuel ürün yönetimi                        | Otomatik ürün yönetimi                           |
| ------------------ | ------------------------------------------- | ------------------------------------------------ |
| Ürünleri oluşturma | Shopier hesabından                          | SosyoSpark panelinden                            |
| Ürün bağlantısı    | Süper yönetici ürünü ve fiyatı onaylar      | Sunucu Shopier’den okur                          |
| Fiyat değişikliği  | Her iki panelde yapılır ve tekrar onaylanır | SosyoSpark fiyatı Shopier’e gönderir ve doğrular |
| Stok takibi        | Satıcı kontrol eder                         | Ödeme kodu verilirken kontrol edilir             |
| Ödeme ve teslimat  | Sipariş API’si ile otomatik                 | Sipariş API’si ile otomatik                      |

Yeni bağlantılarda **Manuel** seçilidir. Önceden kurulmuş otomatik bağlantılar korunur. Ürün sorguları 403 döndüğünde manuel modu kullanabilirsiniz. Her iki modda da sipariş listesine ve tek sipariş ayrıntısına erişim gerekir.

## İlk kurulum

1. Shopier hesabınızda iki aşamalı doğrulamayı etkinleştirin. Hesap Yönetimi → [Kişisel Erişim Anahtarı](https://help.shopier.com/help/kisisel-erisim-anahtari-nedir) bölümünden aldığınız anahtarı sadece bağlantı alanına girin. Anahtarı kimseyle paylaşmayın. Sunucuda şifrelenerek saklanır.
2. Modu seçip **Bağlantıyı doğrula ve kaydet** düğmesine basın. Satışlar kapalı başlar. Sipariş listesinin okunması, tek sipariş ayrıntısının okunabileceğini garanti etmez.
3. Bir, üç, beş ve on katılım hakkı için başlangıç fiyatları sırasıyla 100, 300, 500 ve 1.000 TL’dir. Fiyatlar paket toplamıdır. Aylık ve yıllık Premium fiyatlarını Yönetim → Premium bölümünde kontrol edin.
4. Her ürün dijital, TL cinsinden, indirimsiz, seçeneksiz ve stokta olmalıdır. Sipariş notu alanı görünür olmalıdır. Müşterinin ek ücret veya kampanya nedeniyle farklı bir tutar ödemediğinden emin olun. Her ürünü yalnızca bir pakete bağlayın.
5. Ürün ve sipariş kontrollerini tamamladıktan sonra **Satışları aç** seçeneğini kullanın. Yalnızca onaylı ve etkin ürünlerden yeni ödeme kodu alınabilir. **Satışları durdur** yeni kodları durdurur. Mağazada ilan kapatmak için Shopier’i kullanın.

## Manuel modda ürün bağlama

- Shopier’de hazırladığınız ürünün sayısal numarasını ya da doğrudan ürün bağlantısını ilgili paketin **Manuel ürün bağla** bölümüne girin. Kısaltılmış veya takip parametreli bağlantı yerine ürün numarasını kullanın.
- **Shopier’de ürünü aç** bağlantısından satıcı hesabını, ürünü ve toplam fiyatı kontrol edin. Aynı ürünün müşteri olarak açılabildiğini de doğrulayın. Kontrol kutusunu işaretleyip **Ürünü ve fiyatı onayla** düğmesine basın. Sunucu bu modda mağazadaki ürün bilgilerini okuyamaz.
- Fiyatı önce SosyoSpark’ta değiştirin. İlgili paket yeni satışlara kapanır. Shopier’de aynı fiyatı kaydedin ve SosyoSpark’ta tekrar onaylayın. Bekleyen kodlar oluşturulduğu andaki tutarla doğrulandığından fiyat değişikliğini mümkünse açık sipariş yokken yapın.
- **Bağlantıyı kaldır** yalnızca SosyoSpark eşleştirmesini kaldırır. Shopier’deki ürün ve önceki ödeme kayıtları korunur.

## Otomatik mod ve mod değişikliği

- Önce mevcut ürünleri numaralarıyla bağlayın. **Eksik ürünleri Shopier’de oluştur** gerçek mağazada her eksik paket için ayrı bir ürün açar. Yeni ürünler site logosu, özel listeleme ve 9.999 adet stokla oluşturulur. Satıştan önce görünürlük, stok ve vergi ayarlarını gözden geçirin.
- Ürün oluştururken bağlantı kesilirse önce Shopier mağazanızı kontrol edin. Ürün varsa numarasıyla bağlayın. Oluşmadığından eminseniz iki dakika sonra kilidi kaldırıp yeniden deneyin.
- Ürünleri okuma ve yazma yetkileri farklıdır. Okuma kontrolünün geçmesi yazma yetkisini garanti etmez. Bağlı ürünlerde fiyatı SosyoSpark’tan değiştirin. İletişim kesilirse tutarları karşılaştırın. **Fiyatı yeniden eşitle** paneldeki tutarı tekrar Shopier’e gönderir.
- Mod değiştirdiğinizde veya anahtarı yenilediğinizde numaralar korunur ve satışlar durur. Manuel moda geçtiğinizde ürünleri tekrar onaylayın. Otomatik moda geçişte bağlı ürünlerin bilgileri kontrol edilir. Kontrol başarısız olursa eski mod ve satış durumu korunur.

## İsteğe bağlı 1 TL sipariş kontrolü

**Finans → Yapılan Ödemeler → 1 TL test siparişi** bölümü ödeme almaz ve sahte sipariş oluşturmaz. Normal paket fiyatlarını değiştirmeyin. Bu kontrol yalnızca Shopier’de gerçekten ödenmiş bir sipariş için kullanılabilir.

Ayrı bir dijital üründen tek adet alınmış, sipariş notu yalnızca `SS-TEST` ve toplamı 1,00 TL olan bir siparişin ürün ve sipariş numaralarını girin. Bu bir gerçek ödemeyse Shopier’in koşulları ve ücretleri geçerlidir. Denetim, sipariş ayrıntısının okunmasını, notu ve tutarı doğrular. Test notu kullanıcı ödeme kodu olarak kabul edilmez. Test için hak verilmez ve otomatik iade yapılmaz.

## Normal sipariş ve teslimat

Müşteri web sitesinde Mesafeli Satış Sözleşmesi ile Teslimat ve İade Şartları için ayrı ayrı onay verir, tek kullanımlık kod oluşturur ve bir saat içinde yalnızca seçilen paketten bir adet alır. Sipariş notu sadece bu kodu içermelidir. Ürün veya tutar farklıysa ödeme yapılmamalıdır.

Sunucu, son 24 saatte oluşturulmuş bekleyen kodları yaklaşık 30 saniyede bir kontrol eder. Tarayıcı kapandığında da kontrol sürer. Shopier’deki ödeme durumu, sipariş zamanı, ürün numarası, adet, kod, para birimi, toplam ve iade bilgileri kontrol edilir. Aynı sipariş veya kod ikinci kez hak vermez.

## Yapılan Ödemeler

Yalnızca süper yöneticiler **Finans → Yapılan Ödemeler** bölümüne erişebilir. Ödeme kanalı, sipariş numarası, hesap veya işletme ile arama yapılabilir. Liste, hesaba geçen ödemeleri ve doğrulanan test kayıtlarını içerir. Bekleyen ödeme kodları satış sayılmaz. Saatler Türkiye saatidir.

Shopier ayrıntıları açıldığında mağazadan güncel alıcı ve fatura iletişimi, not ve ürünler okunur. Shopier kişisi ile hakkın verildiği hesap farklı olabilir. Adres, kimlik, vergi ve kart alanları aktarılmaz. Sipariş notunu kişisel veri içerebilen kullanıcı metni olarak ele alın. Yerel kayda alıcı ve not kopyalanmaz. Shopier erişilemezse yalnızca yerel bilgiler gösterilir. Yönetici erişimi denetim kaydına yazılır.

Yeni kodlarda iki onay, sunucu saati ve sürüm ürün kaydında saklanır. Metinler değiştiğinde `checkoutTermsVersion` güncellenmelidir. Eski siparişler için geriye dönük onay üretilmez. Mevcut yasal sayfalar taslak olarak işaretlidir. Satıcı metinlerini kullanıma almadan önce kontrol edin.

Gecikmede yeniden ödeme istemeyin. **Sipariş doğrulama** bölümünden numarasıyla tekrar kontrol edin. Geçerli kodun süresi içinde oluşturulmuş siparişler daha sonra da doğrulanabilir. Hatalı kod, tutar uyuşmazlığı ve teslimattan sonraki iadeler ayrıca incelenmelidir. Sonradan yapılan iade, teslim edilmiş hakkı otomatik geri almaz.
