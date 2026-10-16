# Merge sonrası denetim — 16 Ekim 2026

## En güncel devam denetimi — eski medya ve serbest paylaşım

- PR #49 kullanıcı tarafından merge edilmiş: merge SHA `a6f27b9ac9aeb697c828e5356ccd5f0a0c697d43`. Bu SHA'nın main CI çalıştırması `38930836023` başarılı. Önceki PR başı `7e0112cd5a1ef7f39e2c3cfc14c29d0acf720ef3` için push `38927694131` ve PR `38927730588` kapıları da başarılı. Bunlar aşağıdaki yeni değişikliklerin test sonucu değildir.
- Yeni devam dalı: `fix/legacy-media-delivery`, doğrudan `origin/main` merge SHA'sından açıldı. Önceki değişiklikler korunuyor; merge/deploy/migration/restart yapılmadı.
- Kullanıcının sağladığı mevcut Süper Admin hesabıyla yalnız okuma ağırlıklı tarayıcı denetimi yapıldı. Normal giriş/çıkışın oturum/last-seen etkileri dışında profil ayarı, paylaşım, mesaj, dosya veya uygulama verisi değiştirilmedi. Tarayıcı bütün diğer mutasyonları ve websocket bağlantılarını engelledi. Parola/session/cookie bu rapora veya repoya kaydedilmedi; kullanıcı paylaştığı parolayı değiştirmeli.
- Denetlenen canlı runtime hâlâ `/opt/sosyospark/releases/20261015T183037Z-ced948956652/app`. Eski sürümde mobil footer görünüyordu, profil ilgi alanı kontrolleri yoktu ve yeni şüpheli işlemler yolu ana sayfaya yönleniyordu. Eski runtime gözlemi, merge edilmiş kaynak kodunun başarısızlık/başarı kanıtı olarak sunulmamalı.
- Oturumlu mobil örneklerde ana belge TTFB yaklaşık 0,24–0,58 sn; DOM 0,66–1,22 sn, load 1,1–2,58 sn. Bunlar p95 veya cache kabul testi değildir; mutasyon engelleyen request interception normal HTTP cache davranışını etkiler. Boş vitrin sayfasında 390 px taşma görülmedi; dolu vitrin için önceki CSS/bileşen fixture regresyonu geçerlidir.
- **Somut performans nedeni:** mevcut hesap avatarı 1254×1254 PNG, 1.349.422 bayt; kapak 1672×941 PNG, 2.388.251 bayt. Eski runtime her ikisini `no-store` sunuyordu. Aynı baytlar diske kaydedilmeden yeni dönüşüm yardımcısından geçirildi: avatar WebP 24.650 bayt (~~%98,2 azalma), kapak WebP 257.446 bayt (~~%89,2 azalma). Bunlar dosya boyutu kazanımlarıdır, canlı gecikmenin aynı oranda azalacağı iddiası değildir. İlk soğuk dönüşüm yaklaşık 650/1769 ms sürdü; tekrar erişimde türev önbelleği kullanılır.
- **Yeni düzeltme:** eski sıradan JPG/JPEG/PNG gösterim görselleri okuma sırasında boyutlandırılmış WebP olarak sunulur. Özgün object-store dosyası ve DB anahtarı değiştirilmez. Avatar 512 px, kapak 1920 px, diğer izinli gösterim alanları 2048 px sınırındadır. 32 MiB/512 kayıt/5 dakika süreli process-local LRU, aynı dosyada dönüşüm birleştirme ve en çok 2 etkin dönüşüm uygulanır; aşırı yükte özgün streaming sunumuna dönülür. Kaynak tamponu 16 MiB, decode 40 MP ile sınırlıdır. Put/delete sonrası geçersiz kılınır; iptal edilmiş geç sonuç önbelleğe dönemez. Yetki/DB kontrolleri her HTTP isteğinde korunur.
- Özel kurum belgeleri, ödeme kanıtları, videolar ve mevcut WebP bu okuma önbelleğine girmez. Yeni kurum belge görselleri önceki PR'daki upload dönüşümüyle WebP olur. Moderasyon kanıtı endpoint'i özgün dosyayı açıkça talep eder; kanıt baytları değişmez. Authenticated JSON/admin/özel belge PWA cache yasağı korunur.
- **Yeni gerçek UX eksiği:** seçili ilgi alanı/etkinliği olmayan kişiye yalnız etkinliğe katılma kilidi gösteriliyordu. Akış artık günlük serbest paylaşım hakkını ve profil ilgi alanı düzenleme bağlantısını gösterir. İlgi alanı paylaşımında etkinliğe özgü yanlış geri/placeholder metinleri TR/EN/DE düzeltildi. Kota/backend erişim kontrolleri kaldırılmadı.
- Yeni hedefli API regresyonları: 6 dosya, **29/29 başarılı**. Web birleşik tekrarları: 9 dosya **37/37 başarılı**; bunun 5'i yeni hak/profil regresyonu (hak görünümü, seçili ilgi alanıyla doğrudan paylaşım, tükenen kota, önceki seçimlerin gösterimi/ekleme/çıkarma, boş seçimin kaydedilmemesi). API ve web typecheck başarılı. Değişen kodun scoped lint ve Prettier kontrolleri başarılı; testteki type-import lint hatası düzeltildi. `git diff --check` başarılı.
- Gerçek HTTP/DB regresyonları eklendi: eski kapakta WebP + özgün dosya korunması + cache doluyken dahi anonim erişim reddi; ilgi alanı seçimlerini API ile değiştirip etkinlik olmadan paylaşım + iki eşzamanlı istekte yalnız bir günlük hakkın kullanılması. Bunlar yalnız canonical CI disposable servisleri içinde çalıştırılmalı; canlı DB'de test komutu çalıştırılmadı. Yeni commit için tam CI sonucu henüz yok; önceki yeşil sonucu yeni koda atfetme.
- PR #50 açıldı: https://github.com/SSLap-RooT/projectsosyospark/pull/50. İlk baş `60ec4635fae8fbc373c945dbb1c8a071aebc8737` için PR CI `38932773616` başarısız: API entegrasyonda 351 başarılı / 2 başarısız. Bir test eski rozet yanıtında artık WebP yerine PNG bekliyordu; diğer test oturumsuz medya 401 yanıtında eksik `no-store` başlığını yakaladı. Günlük kota/eşzamanlı paylaşım ve ilgi alanı kalıcılığı regresyonu bu koşuda başarılıydı.
- CI düzeltmesi: merkezi HTTP hata filtresi tüm hata yanıtlarına `Cache-Control: no-store` uygular (guard controller'dan önce reddetse de). Dört hata dalı için yeni birim testi eklendi; mevcut finans filtre mock'u gerçek response arayüzüne uyarlandı. Eski rozet testi WebP gösterimi, DB anahtarının korunması ve özgün PNG baytlarının değişmemesini birlikte denetler. Yeni commit'in tam CI sonucu ayrıca beklenmeli; başarısız ilk koşu gizlenmemeli.
- Sonraki adım: CI düzeltmesini push ederek PR #50'nin exact yeni commit canonical CI sonucunu bekle. Tam CI ve kullanıcı görsel kabulü olmadan “18/18 canlıda tamamlandı” deme. Deploy, üretim migration ve restart hâlâ yetkilendirilmiş değildir.

## Önceki PR #49 denetim kaydı

## Durum ve işlem sınırları

- Çalışma dizini: `/opt/sosyospark/app`.
- Dal: `fix/post-merge-platform-gaps`; başlangıç HEAD ve yerel `origin/main`: `f8c40d389fd20e4390da786938af2bafa89a3383` (PR #48 merge).
- Başlangıç çalışma ağacı temizdi. Kullanıcının son “DEPLOY=READY olana kadar ne gerekiyorsa yap; PR başlatamıyorsan söyle” talebiyle normal commit/push/PR hazırlığı yetkilendirildi. Deploy, canlı migration ve servis yeniden başlatma kapsam dışıdır ve yapılmadı.
- GitHub token'ı başlangıçta PR sorgusunda `Resource not accessible by personal access token (repository.pullRequests)` hatası verdi. Kullanıcı token yetkisini güncellediğini bildirdikten sonra aynı PR sorgusu başarılı oldu; bu dal için mevcut PR bulunmadı. Token/yetki ayarları ajan tarafından değiştirilmedi.
- Denetimde `/opt/sosyospark/current`, `/opt/sosyospark/releases/20261015T183037Z-ced948956652/app` sürümüne bağlıydı; çalışan API ve web süreçlerinin dizini de eski release idi. Merge/yeşil CI, çalışan kodun güncellendiğinin kanıtı değildir.
- `.github/workflows/ci.yml` içindeki Quality gates, `pnpm release:ready` çalıştırır; bu bir üretim deploy işlemi değildir.

## Bu turda düzeltilen gerçek eksikler

1. **Önbellek yarışı:** geç tamamlanan ve bu sırada geçersiz kılınmış istek, yeni verinin üzerine bellek/session önbelleği yazabiliyordu. Yalnız hâlâ güncel olan istek sonucu yazabilir.
2. **Eski akış/hikâye sonuçları:** paylaşım, silme, beğeni, oy ve yorum değişikliklerinden sonra ilgili ilk-akış önbelleği; hikâye değişikliklerinden sonra liste ve oturum önbelleği temizleniyor. Zorunlu hikâye yenilemesi oturum önbelleğini de temizliyor.
3. **Hikâye bant genişliği:** bütün videoların aynı anda ön yüklenmesi yerine yalnız sıradaki medya ön yükleniyor. Beğeni gibi ilgisiz state değişiklikleri ön yüklemeyi yeniden başlatmıyor. Aynı oturumda sonraki hikâyeye geçiş için yeni API isteği gerekmiyor.
4. **Rozet bilgi kutusu:** dokunmada focus/click çakışması, alt/yan kenarlarda taşma, geçersiz metin renk değişkeni düzeltildi. Gerçek boyuta göre konumlanıyor; resize/scroll ile güncelleniyor, Escape ile kapanıyor.
5. **Yükleme yolu güvenliği:** sondaki slash ve query normalleştiriliyor; yükleme güvenliği kontrolünün yüzey eşleşmesini kaçırması önleniyor.
6. **Denetim kaydı hatası:** veritabanına şüpheli yükleme kaydı yazılamaması artık sessizce yutulmuyor. Yapılandırılmış operasyonel hata kaydı ve 503 üretiliyor; dosya kabul edilmiyor. DB erişilemiyorsa olayın yönetim panelinde göründüğü iddia edilemez; operasyonel log izinin incelenmesi gerekir.
7. **Medya cache kapsamı:** rozet ikonları ve sondaki slash içeren izinli medya yolları kapsandı. Özel organizasyon taslak medyası, admin/finans/özel belgeler veya authenticated JSON cevapları PWA cache kapsamına alınmadı.
8. **Özel belge görselleri:** kullanıcı onayıyla kurum belgelerindeki yeni JPEG/PNG yüklemeleri de WebP'ye çevriliyor; boyut ve SHA-256 dönüştürülmüş dosyadan hesaplanıyor. PDF aynı baytlarla korunuyor. API sözleşmesi ve DB kısıtı güncellendi; `0076_organization_document_webp.sql` forward-only migration eklendi, canlıda uygulanmadı. Kullanıcıların doğrudan WebP yüklemesine izin verilmedi.
9. **Mesaja dokunarak yanıtlama:** grup mesaj metnine dokununca Yanıtla seçeneği açılıyor; seçilen mesajın kimliğiyle gönderiliyor ve alıntısı gösteriliyor. Silinmiş mesajlar için bu seçenek yok.
10. **Genel mobil vitrin taşması:** kullanıcı sorunun tüm mobil cihazlarda olduğunu belirtti. Gerçek vitrin bileşeninin statik render'ı + gerçek CSS ile uzun metin/çoklu görsel taşması Chromium'da yeniden üretildi. Grid kolonlarının ve çocuklarının min-content genişliği düzeltildi; uzun profil bağlantısı ve satıcı adı kırılabiliyor. Detay/yönetim durum etiketi kart dışına kaçmak yerine kendi satırında; fiyat satırı gerektiğinde sarılıyor. Kullanılmayan galeri sınıfına yazılmış mobil kural kaldırıldı.
11. **Yatay telefon ve dokunmatik tablet hikâyeleri:** yalnız 767 px altına uygulanan tam ekran kuralı 1024 px'e kadar dokunmatik cihazları da kapsıyor. Uzun yazar adı, sil/kapat kontrollerini 44 px altına küçültemiyor.

## İstenen maddelerin kaynak kodu denetimi

Buradaki “mevcut”, kaynakta uygulama bulunduğu anlamındadır; canlı sürümde görsel/kullanıcı kabulü yapıldığı anlamına gelmez.

| İstek                                                 | Kaynak kodu bulgusu / bu turdaki sonuç                                                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mobil footer gizlensin                                | `features/shell/site-footer.module.css` içinde mobil gizleme mevcut.                                                                                                                 |
| Beğeni/yorum aktör bilgili bildirim                   | Backend actorUserId ile mevcut; gerçek HTTP/DB entegrasyon regresyonu eklendi.                                                                                                       |
| Yükleme kuralları metinleri kalksın                   | `UploadGuidance` null döndürüyor; eski rehber bileşeni kullanılmıyor. Güvenlik limitleri kaldırılmadı.                                                                               |
| Sadece belirtilen sekiz uzantı ve şüpheli işlem kaydı | Global MIME/uzantı/imza doğrulaması ve Süper Admin menüsü mevcut. Slash/audit-hata düzeltmeleri ve yetki/kullanıcı adı regresyonu eklendi.                                           |
| Resimler WebP ve küçük boyut                          | Yeni belge görselleri de kullanıcı onayıyla Sharp WebP dönüşümüne alındı; PDF korunuyor. Ana medyanın dönüşümü mevcut. Eski dosyalar geriye dönük dönüştürülmedi.                    |
| Video sıkıştırma                                      | Sunucuda ffmpeg H.264/AAC, faststart, CRF27, maksimum 1920 ve bitrate sınırı mevcut. Facebook ile aynı altyapı/performans garantisi verilmedi. Eski videolar yeniden işlenmedi.      |
| Rozet hover                                           | Bu tur düzeltildi; bileşen testleri ve üç genişlikte gerçek Chromium kontrolü geçti. Kullanıcı görsel kabulü bekliyor.                                                               |
| Aynı kişinin hikâyeleri arası hızlı geçiş             | Yerel oturum geçişi mevcut; aşırı ön yükleme bu tur düzeltildi, regresyonlar eklendi. Gerçek ağda anlık medya gösterimi garanti edilmedi.                                            |
| Küçük görseller dahi geç yükleniyor                   | Güvenli medya browser cache mevcut; cache yarışı ve rozet kapsamı düzeltildi. Canlı ağ/TTFB/CDN/storage darboğazı ölçümü yapılmadan tüm nedenlerin giderildiği söylenemez.           |
| İlgi alanı/günlük serbest paylaşım hakkı              | `event-feed-composer.tsx` hak göstergesi ve paylaşım akışı; backend günlük kota/transaction kontrolü mevcut.                                                                         |
| Profilde ilgi alanı yönetimi                          | `profile-edit-form.tsx` seçili ilgi alanlarını gösterme, ekleme/çıkarma mevcut.                                                                                                      |
| Mobil vitrin                                          | Genel taşma bu tur yeniden üretildi ve düzeltildi. Dokuz genişlikte Chromium kontrolü başarılı. Kimlik doğrulanmış gerçek sayfa ve kullanıcı görsel kabulü gerekiyor.                |
| Grup mesajını yanıtlama                               | Mesaj metnine dokununca Yanıtla seçeneği açılıyor. Doğru mesaj kimliği, gönderim ve alıntı gösterimi hedefli testte geçti; gerçek cihaz görsel kabulü bekliyor.                      |
| Mobil tam ekran hikâye                                | Yatay telefon ve dokunmatik tablet kapsamı, uzun isimde 44 px kontroller düzeltildi. Beş viewport Chromium kontrolü geçti; gerçek cihazda görsel kabul gerekiyor.                    |
| Menü/medya genel hız                                  | Ön yükleme ve cache düzeltmeleri yapıldı. Canlı oturumlu sayfa geçişleri ve p95 ölçülmedi; “maksimum hız” tamamlandı sayılmıyor.                                                     |
| Çerez politikası ve kalıcı onay                       | Sayfa, footer bağlantısı ve sürümlü localStorage onayı mevcut. Gereksiz tekrar gösterimi engelleniyor. Hukuki uygunluk görüşü verilmedi.                                             |
| VKN/vergi dairesi kaldırılsın                         | Hukuki BusinessDetails alanlarında kaldırılmış. Siparişteki genel vergi tutarları farklı kapsam olduğu için değiştirilmedi.                                                          |
| Yenilemede hikâye/içerik yeniden yavaş yüklenmesin    | Süreli session request cache ve private browser medya cache mevcut; bu tur yarış ve invalidation düzeltildi. Güvenlik nedeniyle tüm verilerin kalıcı PWA cache'e alınması yapılmadı. |

## Doğrulama

- Hedefli API testleri: medya cache, audit ve yükleme güvenliği geçti. Son upload-security çalıştırması: 4/4.
- Hedefli web testleri: request cache + rozet 6/6; feed cache + hikâye 5/5; grup sohbeti 10/10 geçti.
- Gerçek Chromium, gerçek rozet bileşeni ve CSS: 320, 390 ve 768 px genişlikte dokunma, viewport sınırı ve Escape kontrolleri geçti. Bu, bütün platformun uçtan uca tarayıcı kabulü değildir.
- İlk hedefli denemelerde beklenen regresyonlar ve test fixture/type hataları görüldü; düzeltildi. Son kapsamlı typecheck sonucu aşağıdaki tam doğrulamayla belirlenir.
- `git diff --check` geçti.
- Kapsamlı `pnpm release:ready`, kaynak indexine dokunmadan oluşturulan geçici clone içinde başlatıldı. Disposable DB/servisler kullanır; gerçek deploy değildir.
- Clone: `/tmp/sosyospark-postmerge-validation-jUJd6D/app`.
- Test edilen kod candidate tree: `879c2f6f9d7437fd6c2f5162678dbf3a0b995752`. Candidate commit yoktur; bu bir index tree kimliğidir. Bu handoff raporu kod testleri başladıktan sonra eklendiği için candidate kapsamında değildir.
- İlk rapor: `/tmp/sosyospark-release-ready-report-_b105_3a`. FORMAT, LINT, TYPECHECK ve doğrulayıcı sözleşme testleri geçti; kullanıcı belge dönüşümünü de istediğinde eski candidate testi kontrollü durduruldu. Sonuç `FAIL (InterruptedError)`; tam test başarısı değildir. Bu candidate yeni belge dönüşümünü/migration'ı ve mesaja dokunma değişikliğini içermez.
- Belge dönüşümünün hedefli testleri 5/5, güncel grup sohbeti testleri 10/10 geçti.
- Güncel candidate tree: `f307703a7a5b9a8c71c456481344642ad1611f5b`; rapor: `/tmp/sosyospark-release-ready-report-rv81u0ez`. Belge dönüşümü, migration ve mesaja dokunma dahil; bu handoff raporu hariç.
- Güncel birleşik API hedefli testleri: 4 dosya, 15/15 geçti.
- Güncel kapsamlı çalıştırmada format/lint ve bütün birim test paketleri geçti. Migration, ledger ve tekrar-migrate/no-op kontrolleri geçti. Belge HTTP/DB entegrasyonu, kişi bilgili beğeni/yorum bildirimi ve Süper Admin şüpheli yükleme erişimi regresyonları geçti.
- Bu candidate içinde typecheck/build, belge storage yardımcısının uzantı union'ında WebP eksik olduğundan başarısız oldu. `object-storage.service.ts` tanımı kaynakta düzeltildi; bağımsız API typecheck artık başarılı. Bu son düzeltme yukarıdaki candidate tree kapsamında değildir; tam gate yeni tree ile yeniden çalıştırılmalı.
- `f307703a...` çalıştırması tamamlandı: `PORTABLE_READY=FAIL`, yalnız TYPECHECK ve BUILD başarısız. 942 birim, 369 entegrasyon, 12 Node browser/mock ve 542 deployment mock testi başarılı. Migration/ledger/no-op ve compose kontrolleri geçti. Deployment mock testleri gerçek dağıtım değildir.
- Son storage tipi düzeltmesini içeren yeni candidate tree: `30b6f0863807c52e7ef2e386ba695d86c3bd6875`; rapor: `/tmp/sosyospark-release-ready-report-1908_izh`.
- **Son candidate için tam doğrulama sonucu: `PORTABLE_READY=PASS`.** `result.json` bağımsız kontrol edildi. `HOST_READY`, `DEPLOY_SUCCESS`, `DR_COMPLETE`: `NOT_EVALUATED`. Bu sonuç gerçek deploy veya canlı performans kabulü değildir.
- Sonradan eklenen mobil vitrin/hikâye CSS değişiklikleri, `showcase-detail-view.tsx`, yeni vitrin testi ve mobil smoke scripti `30b6f086...` candidate'ına dahil değildir. O çalıştırma PASS olsa bile son çalışma ağacının tam portable doğrulaması sayılmaz.
- Mobil hedefli bileşen testleri: vitrin 2/2, hikâye 2/2 geçti. Vitrin beş görselin korunması/seçimi ve responsive yapı sınıfları doğrulandı.
- Son çalışma ağacında web hedefli regresyonların birleşik tekrarı: 6 dosya, 23/23 geçti. Mobil Chromium smoke tekrarı 14/14; son mobil dosyalar ve handoff için Prettier kontrolü geçti.
- Kaynak CSS + izole fixture Chromium regresyon scripti eklendi: `apps/web/scripts/mobile-media-layout-smoke.mjs`. 320, 360, 390, 430, 640, 767, 768, 844, 1024 px vitrin taşma testleri ve 320×640, 390×844, 844×390, 768×1024, 1024×768 dokunmatik hikâye testleri (safe-area + 44 px kontroller) geçti: 14/14. Sunucuya/üretime istek göndermez. Bu fixture kontrolleri gerçek oturumlu uçtan uca kabul değildir.
- Ayrıca gerçek `ShowcaseDetailView` statik render'ı ve gerçek tasarım CSS'iyle dokuz genişlikte Chromium kontrolü geçti. Geçici kontrol scripti: `/tmp/sosyospark-showcase-mobile-check.mjs`; depo regresyon scriptinden farklı olarak gerçek bileşeni SSR render eder, Next navigation stub kullanır. Telefon/Safari/Android donanım testi yapılmadı.

## Kalan işler / sonraki güvenli adımlar

1. Son mobil düzeltmeleri de içeren commit için GitHub CI sonucunu doğrula; önceki candidate PASS sonucunu son commit'in sonucu gibi sunma. CI push tetikleyicisiyle `pnpm release:ready` çalıştırır.
2. Oturumlu gerçek tarayıcıda mobil vitrin, hikâye tam ekranı, profil ilgi alanları, kota ve mesaj yanıtlama etkileşimini kontrol et; kullanıcının görsel kabulünü al.
3. Belge dönüşümünün HTTP/DB entegrasyonu ve yeni migration'ın disposable DB'de uygulanması tam gate içinde geçti; son commit CI sonucuyla da doğrulanmalı.
4. Yetkili dağıtım sonrasında çalışan release kimliğini doğrula; gerçek ağ/cihaz üzerinde ilk/tekrar medya yükleme, menü geçişi ve TTFB ölç. Mevcut eski medyanın dönüşümü isteniyorsa ayrı, onaylı, geri alınabilir işlem planı gerekir.
5. Commit/push/PR hazırlığı son kullanıcı talebi kapsamındadır; merge veya deploy yetkisi değildir. Yeni `0076_organization_document_webp.sql` migration'ı yalnız ayrıca yetkili dağıtımın parçası olarak uygulanmalı. Üretim migration/deploy/restart yapılmamalı.

`PORTABLE_READY` ancak tam kapılar geçerse söylenebilir; `HOST_READY`, `DEPLOY_SUCCESS`, `DR_COMPLETE` bu doğrulamanın kapsamı dışındadır. Canlı sürümde tüm 18 isteğin tamamlandığına dair başarı iddiası yoktur.
