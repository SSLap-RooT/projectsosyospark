# İl haberleri ve muhabir sistemi — uygulama ve devir notu

Dal: `feat/local-news-reporters` · Başlangıç: `6adc02d` · Tarih: 17–18 Ekim 2026 (UTC)

## Kapsam

- Mevcut serbest/etkinlik paylaşım kartı korunur. Aynı kompakt seçim listesine üçüncü satır olarak **Haber paylaşımı** eklenir. Mobilde mevcut paylaşım paneli, masaüstünde aynı modal kullanılır.
- Haber kullanıcının aktif ilinde hazırlanır. Kaynak ilçesi yönetici yetkisini sınırlandırmak için kaydedilir; yayımlandığında o ilin bütün ilçelerindeki kullanıcılara ilgi alanlarından bağımsız gösterilir. Engellemeler ve mevcut moderasyon görünürlüğü korunur.
- Bir haber, metinle birlikte 1–4 fotoğraf veya sunucuda ses akışı doğrulanmış tek video içerir. Karışık fotoğraf/video yüklemesi kabul edilmez. Mevcut güvenli yükleme, WebP ve video optimizasyon hattı kullanılır.
- Galeri/kamera seçenekleri ve zorunlu özgün çekim/hak sahipliği beyanı vardır. Tarayıcı bir dosyanın gerçekten kullanıcının telefonuyla çekildiğini kesin olarak ispatlayamaz. Bu nedenle sistem bu iddiayı kriptografik doğrulama olarak sunmaz; beyanı saklar ve incelemeye açar.
- Kullanıcı başına İstanbul takvim gününde en fazla **2 yeni haber** sunulur. Muhabirler de bu sınıra tabidir. Bu hak serbest paylaşım kotasından ayrıdır. Ret/kaldırma hakkı iade etmez; haber revizyonu yeni hak tüketmez. İl değişikliği günlük hakkı sıfırlamaz.
- Muhabir olmayanın haberi yönetici onayına gider. İl yöneticisi kendi ilini, ilçe yöneticisi kaynak ilçesini, süper admin bütün illeri inceleyebilir. Yalnızca aktif süper yönetici kendi bekleyen haberini gerekçe yazarak onaylayabilir. Bu karar yönetici geçmişinde ayrıca belirtilir. İl ve ilçe yöneticileri kendi haberlerini onaylayamaz.
- Aynı ilde ilk kez onaylanan **10 farklı haber** otomatik muhabir rozeti/yetkisi kazandırır. Aynı haberin revizyonları tekrar sayılmaz. Aktif muhabir ön onay olmadan yayımlar; işlemi geçmişe/audite yazılır.
- Süper admin, gerekçe yazarak mevcut muhabir yetkisini geri alabilir/yeniden etkinleştirebilir. İptal edilen yetki eski onay sayısı nedeniyle kendiliğinden geri verilmez. İl değişikliğinde rozet ve onay sayısı yeni ile aktarılmaz.
- Onaylı haberin normal kullanıcı tarafından gönderilen yeni sürümü incelenirken önceki onaylı sürüm yayında kalır. Aktif muhabirin revizyonu doğrudan yayımlanır. Sürüm çakışmaları reddedilir.
- Gerekçeli ret, düzeltme isteme, geri çekme/yayından kaldırma, işlem geçmişi ve kullanıcı bildirimleri eklenmiştir. Genel gönderi silme yolu haberlerin gerekçeli kaldırma sürecini atlayamaz.
- Askıya alınmış, kapatılmış veya paylaşım kısıtlaması bulunan hesaplar haber/muhabir yetkisiyle kısıtlamayı aşamaz.

## Teknik giriş noktaları

- Sözleşmeler: `packages/contracts/src/news.ts`.
- İleri yönlü migration: `packages/database/drizzle/0079_local_news.sql`. Önceden uygulanmış migration değiştirilmedi.
- API: `apps/api/src/news/`; `/api/v1/news` altında oturumlu/member erişimi, yazmalarda Origin kontrolü ve coğrafi repository policy.
- İnceleme listesi varsayılan olarak bekleyen haberleri açar; durum filtresi/sayfalama içerir. Muhabir yönetimi süper admin ile sınırlı, arama ve sayfalama içerir.
- Yönetim adresleri: `/yonetim/haberler`, `/en/admin/news`, `/de/admin/nachrichten`.
- UI: `apps/web/src/features/news/`; TR/EN/DE metinleri. Bildirimden `/profil#news-composer` ile Haberlerim açılır. Panel kapatılınca bağlantı işareti temizlenir; aynı bildirim bağlantısı paneli yeniden açabilir.
- Özel haber/taslak medyası yalnız yazar veya yetkili inceleyen tarafından okunabilir; `private, no-store` döner ve PWA önbelleğine alınmaz. Yayımlanmış gönderi medyası mevcut görünürlük kontrollü gönderi yolundan sunulur.
- Kota, onay ve muhabir değişiklikleri kullanıcı satır kilidiyle sıralanır. Güncel yönetici ataması işlem içinde tekrar kontrol edilir. Liste içerikleri toplu sorgularla yüklenir.
- Kamera/galeri seçimleri mevcut dosya doğrulamasından geçer; yalnız istemcinin MIME/uzantı/`hasAudio` iddiasına güvenilmez.

## Doğrulama kaydı

Canlı veritabanı veya canlı test hesabı kullanılmadı. PostgreSQL testleri, daha önce mevcut olan izole test PostgreSQL örneğinin `127.0.0.1:55489` portundaki **`ss_news_feature_20261018`** adlı ayrı veritabanında çalıştırıldı. Sıfırdan migration geçmişi bu ayrı veritabanına başarıyla uygulandı. Bu test veritabanındaki UUID'li fixture kayıtları üretim verisi değildir.

| Kontrol                               | Sonuç                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| API tam birim testi                   | PASS — 43 dosya, 320 test                                                                       |
| Ortak sözleşmeler tam birim testi     | PASS — 19 dosya, 174 test                                                                       |
| Gerçek PostgreSQL haber entegrasyonu  | PASS — 9 test                                                                                   |
| Web tam birim testi                   | PASS — 80 dosya, 493 test; haber ve mevcut composer testleri dahil                              |
| Chromium responsive smoke             | PASS — 320, 390, 768, 1440 px; 44 px geri düğmesi, mobil 16 px form alanları ve koyu tema dahil |
| API, Web, Contracts ve Database lint  | PASS — hata yok; web paketinde değiştirilmeyen dosyalara ait 21 mevcut uyarı var                |
| API ve Web typecheck / Database build | PASS                                                                                            |
| Genel `pnpm format:check`             | PASS                                                                                            |
| Tam production build                  | PASS — 8/8 görev; web 174/174 statik sayfa, API ve worker dahil                                 |

Entegrasyon senaryoları: ilgi alanı olmadan il içindeki başka ilçeye görünürlük, il dışına erişim engeli, kullanıcı engelleme, özel medya, kendi haberini yalnızca süper yöneticinin onaylayabilmesi, coğrafi yetki/iptal edilmiş yönetici ataması, eşzamanlı kota, revizyon/önceki yayının korunması, 10. onayla gerçek profil rozeti, doğrudan yayın, iptal/yeniden etkinleştirme, il değişikliği, ödünç/sessiz/karışık medya reddi, filtre/sayfalama ve paylaşım yaptırımları.

HTTP birim testleri gerçek Nest controller/Origin ve member guard'larını, repository/storage taklitleriyle çalıştırır. Responsive test gerçek UI bileşenlerini Chromium'da taklit HTTP cevaplarıyla açar. Bunlar tam uçtan uca canlı yükleme/MinIO/Redis/bildirim teslimi testi değildir. Fiziksel iPhone/Android cihaz testi yapılmadı; viewport testleri bütün fiziksel cihazlarda test yapıldığı anlamına gelmez.

Tekrar çalıştırma:

```bash
pnpm --filter @sosyospark/api test:unit
pnpm --filter @sosyospark/contracts test:unit
pnpm --filter @sosyospark/web test:unit
# Yalnız bu işe ayrılmış test DATABASE_URL ortam değişkeniyle:
pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/news/news.integration.test.ts
# Kurulu Chromium yolu NEWS_SMOKE_CHROMIUM_PATH ile belirtilebilir:
pnpm --filter @sosyospark/web exec node scripts/news-responsive-smoke.mjs
```

Smoke aracı geçici bir loopback preview sunucusu açar; iş bitince kendi sunucusu/tarayıcısını kapatır. Ekran görüntüleri `/tmp/ss-news-browser-*` altındadır; production route veya servis oluşturmaz.

Son başarılı responsive testin görselleri: `/tmp/ss-news-browser-AvdViL`. Dört viewport'ta aynı haber bildirim bağlantısını arka arkaya açma/kapama kontrolü de geçti. Bu son çalıştırmadaki mobil koyu tema ve masaüstü seçim paneli görselleri ayrıca gözle incelendi. Mevcut serbest/etkinlik satırları korunmuştur. Son bağlantı düzeltmesinden sonra haber/composer hedefli 17 test tekrar PASS aldı.

Disk korumalı ilk tam derleme 10,4 GiB güvenlik payında kontrollü durduruldu (çıkış 75; kod derleme hatası raporlanmadı). Yedek veya eski sürüm silinmedi. İkinci doğrulama için yalnız çalışma kopyasının `.next/cache/webpack` önbelleği geçici RAM alanına taşındı; disk, RAM ve tmpfs koruması kullanıldı. Bu yerel test düzenlemesi deploy/Next.js proje konfigürasyonunu değiştirmez. İlk deneme kaydı: `/opt/sosyospark/work/news-guarded-build-result.json`; RAM önbellekli deneme: `/opt/sosyospark/work/news-guarded-build-tmpfs.log` ve aynı önekteki `-result.json`.

Son tam derleme `2026-10-18T00:04:09.735Z` tarihinde çıkış **0** ile tamamlandı; koruma nedeniyle durma olmadı. Komut: `pnpm exec turbo run build --cache=local:r --concurrency=1` (`NODE_ENV=production`). Sekiz görevin tamamı başarılı, üçü önbellekten; web, API ve worker yeniden derlendi. Derleme sonunda boş alan **12.276.305.920 bayt (yaklaşık 11,43 GiB)** idi. Kendi derleme oturumunda çalışan süreç kalmadığı doğrulandı. Yalnız bu testin üretilmiş geçici RAM önbelleği ve ona ait yerel sembolik bağlantı kaldırıldı; standart boş `.next/cache/webpack` dizini geri oluşturuldu. Kod, kullanıcı verisi, yedek veya release silinmedi. Tam `release:ready` kapısı ve GitHub CI bu yerel derleme ile aynı şey değildir; henüz çalıştırılmadı.

## Yedek ve güvenli geri dönüş

Uygulama öncesi doğrulanmış, root erişimli yedek:

`/opt/sosyospark/backups/pre-news-20261017T230646Z-76d7743d`

Yaklaşık 30 MiB: PostgreSQL custom dump ve globals, çalışma/aktif sürüm kaynak arşivleri, Git bundle, özel konfigürasyonlar, systemd/nginx konfigürasyonu, o an envanterdeki 19 MinIO nesnesi ve aktif sürüm kimliği. Bağımlılık/derleme klasörleri kaynak arşivine dahil edilmedi. SHA-256, gzip, PostgreSQL dump listeleme/çözümleme ve Git bundle doğrulamaları geçti. **Tam restore provası yapılmadı.**

`SHA256SUMS` dosyasının SHA-256 değeri:

`680ba020b3ec7ab00670126dcefee3b8322f34fa4db2657e9d6d827abb48d812`

Sınırlar: yedek aynı disktedir; bağımsız felaket kurtarma kopyası değildir. DB ve medya yedekleri tek atomik anı temsil etmez. Redis/TLS anahtarları bu yedeğe dahil değildir. Önceki eksik deneme dizini korunmuştur; doğrulanmış yedek olarak kullanılmamalıdır.

Kod geri dönüşü normal revert PR'ı/manuel deploy sürecinden geçer. Migration ileri yönlüdür; otomatik tablo silme/down migration yoktur. Özellik kullanıldıktan sonra eski DB dump'ına dönmek sonradan oluşan veriyi kaybettirebilir; yeniden onay, yeni yedek ve kontrollü geri dönüş planı gerekir. Yeni haber tablolarında `ON DELETE RESTRICT` bilerek kullanılır; eski demo temizleme aracı haber oluşturmuş hesaplar için kullanılmadan önce ayrıca uyarlanmalı/doğrulanmalıdır. Bu çalışma demo temizliği çalıştırmaz.

## Yayına çıkış sınırı

- Production migration, deploy, canlı veri temizliği veya servis yeniden başlatma yapılmadı.
- Çalışma başındaki aktif sürüm: `/opt/sosyospark/releases/20261017T150051Z-3f69b26b2245/app`.
- Kullanıcıya ait önceden değişmiş `CODEX_HANDOFF.md` ve mevcut güncelleme/ilgi öneri Markdown dosyaları bu özellik için değiştirilmez.
- Yeni bağımlılık veya lockfile değişikliği gerekmedi. Kullanıcı 18 Ekim 2026 tarihinde commit/push/PR açılmasını onayladı. Bu belgede CI/PR yeşil veya DEPLOY=READY iddiası yoktur; sonuç GitHub'da ayrıca doğrulanmalıdır.
- En az **10 GiB** boş alan şartı korunur. Yeni tam disk/medya yedeği tekrarlanmaz. Ağır derleme gerekiyorsa yalnız kendi derleme işlem grubunu durdurabilen, eşikten önce disk koruması kullanılır.
- Lokal kontroller sonrası kapsamı gözden geçirilmiş commit/PR ve CI; ardından kullanıcı tarafından normal manuel deploy/migration akışı gerekir. Üretimde yeni sürüm doğrulanmadan canlı özellik çalışıyor denmez.
