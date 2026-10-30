# Etkinlik ve işletme değerlendirmeleri

Etkinliğe katılımı doğrulanan üyeler, etkinliğin gerçek bitiş zamanından sonra
etkinliği ve resmî ev sahibi işletmeyi birbirinden bağımsız değerlendirebilir.
Her değerlendirme 1–5 tam sayı puan ve 3–2000 karakterlik yorum içerir. İkisinin
birden gönderilmesi zorunlu değildir. Sonradan değerlendirme için ek süre sınırı yoktur.

## Sunucuda uygulanan kurallar

- Etkinlik `published` veya `completed` olmalı ve `ends_at` geçmiş olmalıdır.
  Yalnız `completed` durumuna geçirmek erken değerlendirmeye izin vermez.
- Aktif `confirmed`/`checked_in` katılımın gerçek `event_check_ins` kaydı
  `verified` olmalı; doğrulama kaynağı `event_qr`, `event_code`, `organizer`
  veya `ticket_scan` olmalıdır. `self_present`, bekleme listesi ve iptal edilen
  katılım yeterli değildir. Yönetici rolü bu şartların yerine geçmez.
- İşletme, istemciden alınmaz: giriş kaydındaki resmî ev sahibi ataması üzerinden
  belirlenir. Eski snapshot'sız kayıtlarda yalnız girişten önce atanmış ve hâlâ
  aktif ev sahibi kullanılabilir. Girişten sonra atanmış işletme değerlendirilmez.
  İşletme ve profili aktif olmalıdır; kurumlar bu değerlendirme hedefi değildir.
- Kullanıcı/etkinlik/hedef birleşimi veritabanında benzersizdir. İki eşzamanlı
  gönderim iki değerlendirme oluşturmaz. Etkinlik ve katılım satırları yazma
  sırasında kilitlenerek uygunluk yeniden kontrol edilir.
- Yorum doğrudan yayınlanır. Yalnız yazarı düzenleyebilir veya silebilir.
  Yazarın sildiği değerlendirme aynı kimlikle yeniden yayınlanabilir; moderasyonun
  kaldırdığı yorum düzenleme veya yeniden gönderimle geri getirilemez.
- Yorum listeleri mevcut coğrafi erişimi, etkinlik/yazar durumlarını ve karşılıklı
  engellemeyi korur. Soyadını gizleyen yazarın soyadı yanıt içinde paylaşılmaz.
  Silinen/kaldırılan yorumlar puan ortalamasına ve sayıya katılmaz.
- Üyeler ve işletmenin sahibi/aktif yetkilisi mevcut şikâyet sistemiyle bildirim
  gönderebilir. İşletme başkasının yorumunu silemez. Yalnız kapsamı yetkili yönetici
  `remove_review` kararını uygulayabilir. Şikâyetin ilk puanı ve metni kanıt olarak
  saklanır; sonraki düzenleme bu kanıtı değiştirmez. Bildirenin kimliği yazara açılmaz.
- Okumalar oturum; yazmalar oturum ve origin denetiminden geçer. Yorum yazma/düzenleme
  mevcut `commenting` yaptırımını da uygular. Yanıtlar `private, no-store` döner;
  API yanıtları PWA önbelleğine eklenmez.

İşletme için sayı ve ortalama, doğrulanmış etkinlik katılımları üzerinden gönderilmiş
ayrı değerlendirmeleri sayar. Aynı üyenin farklı etkinliklerdeki deneyimleri ayrı
kayıttır; aynı etkinlik için ikinci kayıt kabul edilmez.

## API ve arayüz

| Uç                                        | Davranış                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `GET /api/v1/events/:slug/reviews`        | Etkinlik yorumları, özet, uygunluk, üyenin iki hedefteki kendi yorumları |
| `POST /api/v1/events/:slug/reviews`       | `{ target: 'event' veya 'business', rating, body }`                      |
| `PATCH /api/v1/reviews/:publicId`         | Yalnız yazar: `{ rating, body }`                                         |
| `DELETE /api/v1/reviews/:publicId`        | Yalnız yazar: yayından kaldırma                                          |
| `GET /api/v1/organizations/:slug/reviews` | İşletme yorumları, özet ve doğrulanmış uygun etkinlik bağlantıları       |
| `POST /api/v1/reports`                    | Mevcut uç; `targetType: 'review'`                                        |

Listeler en yeni yorumdan başlar; `limit` 1–30, `cursor` son yorumun UUID'sidir.
Etkinlik sayfası ayrı ve isteğe bağlı iki form sunar. İşletme ana sekmesi son üç
yorumu, puan ortalamasını ve tüm yorumlara geçişi gösterir. İşletme yorumları
sekmesi ve işletme profil yönetimi mevcut yorumları ve şikâyet eylemini sunar.
İşletmeden yeni yorum göndermek isteyen üye uygun katıldığı etkinliğe yönlendirilir.

## Migration ve manuel dağıtım

Yeni, ileri yönlü migration'lar:

- `0087_event_business_reviews`: değerlendirme tablosu, FK'ler, tekillik,
  puan/metin/hedef/durum kontrolleri ve yayın indeksleri.
- `0088_review_moderation_target`: mevcut PostgreSQL moderasyon hedef enum'una
  `review` değerini ekler.

Eski migration'lar değiştirilmez. Mevcut veriye backfill, silme veya reset gerekmez.
Yeni API ile web birlikte dağıtılmalı; mevcut dağıtım sürecindeki migration
adımı yeni API trafiğe alınmadan önce tamamlanmalıdır. Uygulama rollback'i için
bu eklemeleri silmek gerekmez; eski sürüm yeni tabloyu kullanmaz.

Bu çalışma deploy komutu, production migration, servis restart'ı veya `current`
symlink değişikliği çalıştırmaz. `pnpm release:ready` portable doğrulamasıdır;
production yetkilendirmesi ve host kontrolleri mevcut manuel dağıtım sözleşmesine
aynen tabidir. PR/feature CI başarısı canonical `main` CI şartının yerine geçmez.

## Test kapsamı

Sözleşme ve policy testleri puan/metin sınırlarını, sahte alanların reddini,
gerçek bitiş zamanını ve doğrulama türlerini kapsar. HTTP entegrasyon testleri
bağımsız yayın, yarışan gönderimler, sahiplik, gizlilik, origin/oturum/coğrafya,
düzenleme/silme, şikâyet kanıtı ve yönetici kaldırmasından geri dönüşün engellenmesini
kontrol eder. Arayüz testleri ayrı formları, onaylı silmeyi, son üç yorum alanını
ve işletmeden uygun etkinliğe yönlendirmeyi kontrol eder.

Testler yalnız ayrı disposable veritabanlarında çalıştırılır. Üretim `.env.local`
ile integration testi çalıştırılmaz. Son yürütülen kontrollerin kanıtı PR ve
portable release raporunda belirtilir; bu belge çalıştırılmamış testi PASS saymaz.
