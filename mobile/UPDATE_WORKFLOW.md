# Web ve native güncelleme akışı

Bu düzen aynı ürünün iki arayüzünü aynı PR içinde takip eder. Web ekranı, CSS veya React DOM kodu otomatik olarak React Native ekranına dönüşmez. Etki bildirimi, görsel veya işlevsel eşleşmenin kanıtı değildir; geliştirici incelemesini zorunlu kılar.

| Değişiklik                                                   | Mobilde yapılacak iş                                                                         | Kullanıcıya dağıtım                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Duyuru, etkinlik, mesaj ve mevcut API'nin döndürdüğü veriler | Mobilin zaten desteklediği veri ise ek istemci kodu gerekmez                                 | Sunucu deploy'u ve sonraki veri isteği               |
| Sunucu iş kuralı veya API                                    | Eski uygulamaların yanıtı okuyabildiğini kontrol et; kırıcı değişiklikte geçiş desteği sağla | Uyumlu değişiklikte sunucu deploy'u                  |
| Yeni ekran, düğme, akış, görünüm veya çeviri                 | Aynı PR'da web ve native karşılıklarını güncelle ve ayrı ayrı doğrula                        | Mevcut düzende yeni mağaza sürümü                    |
| Native kütüphane, izin, SDK veya uygulama yapılandırması     | Native proje ve gerçek cihaz doğrulaması                                                     | Yeni imzalı AAB; ileride iOS için ayrı mağaza sürümü |

## PR ve CI

Web/API/worker/ortak sözleşme/veritabanı veya native çalışma kodunu değiştiren PR, `mobile/change-impact.json` dosyasını da günceller. Bildirimde değişen her ilgili dosya, mobil etkisi, dağıtım yolu ve gerekçesi bulunur. Native kod değişmişken yalnız sunucu deploy'u seçilemez. Bilerek yalnız webi etkileyen SEO gibi bir değişiklik `no-client-change` ve somut gerekçesiyle belirtilir.

Yerel kontrol: `node mobile/scripts/check-change-impact.mjs --staged`.

CI içinde native TypeScript/test ve Windows PowerShell 5.1 imzalama testleri ayrı işlerde çalışır; `Quality gates` bu işlere bağlıdır. Mobil workspace kendi dondurulmuş pnpm kilidini kullanır. Web/sunucu release gate'i korunur.

Başarılı `main` CI sonrasında **Mobile source package** iş akışı yalnız mobil kaynakları ve derlenmiş ortak sözleşmeleri bir Windows artifact'ı olarak hazırlar. Server deploy'u başlatmaz. Ayrı Windows AAB aracı, imzalama anahtarı, sürüm kodu ve Play yükleme adımları için [RELEASE_WINDOWS.md](RELEASE_WINDOWS.md) kullanılır.

Yeni API uçları ve alanları önce uyumlu şekilde eklenir; eski uygulamalar hâlâ kurulu olabileceği için mevcut API alanları web deploy'u ile birden kaldırılmaz. Yeni özelliğin native arayüzü ve gerekiyorsa mağaza sürümü aynı PR planında yer alır.

## İleride mağaza dışı JavaScript güncellemesi

Şu an OTA kurulu değildir. JavaScript ve asset güncellemeleri için `expo-updates`, kendi VDS'mizdeki protokol uyumlu sunucuyla kullanılabilir; zorunlu bir EAS aboneliği gerektirmez. Bunun imza doğrulaması, runtime uyumluluğu, geri dönüş ve ayrı yayın onayı hazırlanmalıdır. İlk kurulum ayrıca yeni native derleme gerektirir. Yeni native modül veya izin değişiklikleri yine mağaza sürümü gerektirir. Sunucu kaynak ve trafik tüketimi devam eder.

Kaynak: [Expo Updates: custom remote update services ve runtime version](https://docs.expo.dev/versions/latest/sdk/updates/).
