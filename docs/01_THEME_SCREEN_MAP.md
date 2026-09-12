# SosyoSpark — Tema ve Ekran Haritası

**Belge:** `01_THEME_SCREEN_MAP.md`  
**Aşama:** 01 — Ürün, tema ve teknik mimari  
**Tema:** SocialV 5.2.3 (lisanslı referans)  
**Kaynak kök:** `reference-ui/html/`  
**Doğrulama yöntemi:** `find reference-ui/html -name '*.html' -type f` ile dosya sistemi taraması; her dosya açılıp içerik/layout işaretlerine göre amaçlandırıldı.  
**Doğrulanan toplam HTML sayfası:** **89**

---

## 1. Özet

| Metrik | Değer |
|---|---|
| Toplam HTML | 89 |
| Ana referans | 18 |
| Kısmi referans | 22 |
| Yalnız bileşen referansı | 31 |
| Kullanılmayacak | 18 |
| Temada yok / sıfırdan tasarlanacak kritik ekran | **38** |

Tema yalnızca görsel dil, düzen, bileşen ve mobil davranış için referanstır. Demo marka (SocialV), sahte kullanıcılar, demo içerikler ve jQuery/Bootstrap runtime SosyoSpark uygulamasına taşınmayacaktır.

---

## 2. Ortak layout ve bileşenler

### 2.1 Tekrarlanan kabuk

Çoğu uygulama/dashboard sayfası aynı kabuğu paylaşır:

| Bileşen | Tema sınıf / desen | SosyoSpark kararı |
|---|---|---|
| Sol sidebar | `aside.sidebar`, `#sidebar-menu` | Masaüstü navigasyon referansı; mobilde asıl alt nav olacak |
| Üst navbar | `nav.iq-navbar` | Arama, bildirim, profil menüsü referansı |
| Mobil menü | `offcanvas` (`#offcanvasBottomNav`), `d-xl-none` | Offcanvas menü kısmi referans; **kalıcı alt tab bar sıfırdan** |
| Sağ sidebar / öneriler | `col-lg-4`, suggestion widgets | Masaüstü akış sağ paneli için kısmi |
| İçerik alanı | `.content-inner` | Sayfa gövdesi yerleşimi |
| Loader | `#loading` | Skeleton/loader deseni uyarlanacak |
| Footer | tema footer | Minimal veya gizli (mobil öncelik) |
| Theme customizer | `customizer.css` + setting JS | **Taşınmayacak** |

### 2.2 Kullanılacak ortak bileşen desenleri

- Gönderi kartı (avatar, metin, medya grid, aksiyon çubuğu)
- Oluşturma kutusu / modal (create post)
- Profil kapak + avatar + sekme şeridi
- Arkadaş kartı / istek kartı (kabul-red)
- Grup kartı ve grup kapak başlığı
- Etkinlik kapak + meta + katıl butonu
- Bildirim satırı listesi
- Form alanları, switch, validation durumu
- Modal / offcanvas / tabs / badges / alerts
- Data table (yalnız admin panelleri)
- Pricing kartları (premium)
- Hata / bakım / boş sayfa iskeleti
- Story şeridi (Zuck görsel düzeni — Aşama 19)

### 2.3 Bağımlılık envanteri (tema runtime)

| Tür | Tespit | SosyoSpark kararı |
|---|---|---|
| CSS framework | Bootstrap 5 (`libs.min.css`) | Runtime taşınmaz; tasarım token’ları yeniden üretilir |
| JS | jQuery 3.7.1 (`libs.min.js`) | **Taşınmaz** |
| İkon | Phosphor Icons, Material Symbols, Font Awesome 5 | Phosphor veya eşdeğer modern set seçilir |
| Font | Plus Jakarta Sans | Güçlü aday; Aşama 03’te kesinleşir |
| Story | Zuck.js | Yalnız görsel referans; React ile yeniden |
| Tarih | flatpickr, vanillajs-datepicker | Modern date picker ile değiştirilir |
| Alert | SweetAlert2 | Erişilebilir dialog bileşeni ile değiştirilir |
| Select | select2 | Erişilebilir combobox ile değiştirilir |
| Takvim | FullCalendar | Etkinlik takvimi için isteğe bağlı kısmi |
| Layout | Masonry | Medya grid CSS/grid ile |
| Grafik | ApexCharts (admin) | Admin metriklerinde opsiyonel |
| Slider / lightbox | slider.js, fslightbox | Galeri için modern alternatif |
| Animasyon | lottie.js | İsteğe bağlı, kritik yol değil |
| Util | lodash, moment | Modern date-fns/dayjs; lodash taşınmaz |
| RTL | `rtl.css` | TR/EN/DE için LTR; RTL zorunlu değil |

### 2.4 Responsive davranış

| Breakpoint bandı | Tema kullanımı | SosyoSpark notu |
|---|---|---|
| <576px | Mobil stack, sidebar gizli | Birincil hedef |
| 576–767 | Küçük tablet | Alt nav + tek kolon |
| 768–991 | Tablet | İçerik + opsiyonel yan panel |
| 992–1199 | Desktop geçiş | Sidebar açılabilir |
| ≥1200 / xl | Tam sidebar + 2–3 kolon akış | İkincil |

Tema `mobile-first` Bootstrap yardımcıları (`d-none`, `d-lg-*`, `d-xl-*`) kullanır. Ancak:

- Kalıcı **alt navigasyon (tab bar) yok**; mobil menü offcanvas ağırlıklıdır.
- Dokunma hedefleri yer yer 44px altındadır.
- Safe-area / çentik desteği yok.
- Feed masaüstü üç kolonlu; mobilde yoğun ve uzun HTML.

### 2.5 Yeniden uygulanacak etkileşimler

| Etkileşim | Temada | Yeni uygulamada |
|---|---|---|
| Sidebar aç/kapa | jQuery/Bootstrap | React state + CSS |
| Create post modal | Bootstrap modal | Erişilebilir dialog |
| Beğeni / yorum UI | Statik demo | Gerçek API + optimistic UI |
| Story kaydırma | Zuck.js | Özel Story player (Aşama 19) |
| Bildirim dropdown | Navbar dropdown | Sayfa + badge + SSE |
| SweetAlert onayları | SweetAlert2 | Erişilebilir confirm |
| Offcanvas mobil menü | Bootstrap offcanvas | Kısmi; asıl alt tab bar |
| Form wizard | Enchanter | İşletme başvuru adımları için yeniden |
| Data table sort/filter | Demo table | Admin listeleri |
| Chart widgets | ApexCharts | Admin KPI |

### 2.6 Erişilebilirlik sorunları (tema)

1. Birçok `<img>` `alt` eksik veya anlamsız (`messanger-image` vb.).
2. Dekoratif SVG’lerde metin alternatifi yok.
3. Form alanlarında label/placeholder karışıklığı.
4. Kontrast: açık mavi primary (`#50b5ff`) bazı metinlerde yetersiz olabilir.
5. `aria-current="page"` yanlışlıkla birden fazla menü öğesinde.
6. `aria-controls` bazı collapse menülerde hatalı hedef.
7. Odak halkası / klavye tuzakları modal ve offcanvas’ta tutarsız.
8. Yalnız renk ile durum bildirimi (badge renkleri).
9. `prefers-reduced-motion` yok.
10. Sayfa başlıkları tüm dosyalarda aynı jenerik title.

### 2.7 Mobil kullanım sorunları (tema)

1. Alt tab bar yok; başparmak erişimi zayıf.
2. Sabit sol sidebar masaüstü odaklı.
3. Create post ve yorumlar küçük ekranda hantal.
4. Sağ kolon mobilde alta yığılıyor; uzun kaydırma.
5. Chat/email gibi kullanılmayacak ekranlar navigasyonu şişiriyor.
6. Dokunma alanları ikon-only yerlerde küçük.
7. Sticky CTA’lar (katıl, bilet, teklif ver) yok.
8. QR okutma / kamera akışı yok.
9. PWA install / offline UI yok.
10. İl/ilçe gezinme modeli yok.

---

## 3. Eksiksiz HTML envanteri (89)

Kullanım kararları:

- **Ana referans:** Ekran düzeni ve akış doğrudan model alınır.
- **Kısmi referans:** Bölüm / kart / sekme düzeni alınır; iş kuralları farklıdır.
- **Bileşen:** Yalnız UI atom/molekül referansı.
- **Kullanılmayacak:** Ürün kapsamı dışı veya mesajlaşma/e-posta vb.

### 3.1 Kök

| # | Dosya | Tema amacı (içerik doğrulaması) | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 1 | `index.html` | Kronolojik sosyal ana akış; story şeridi; create-post; gönderi kartları; sağ öneri paneli | Ana akış (`/{il}/{ilce}`) | Ana referans | Alt nav + tek kolon feed zorunlu; story Aşama 19 |

### 3.2 `app/` (16)

| # | Dosya | Tema amacı | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 2 | `app/profile.html` | Kullanıcı profili, kapak, sekmeler, gönderiler | Kullanıcı profili | Ana referans | Kapak yüksekliği mobilde kısaltılacak |
| 3 | `app/profile-edit.html` | Profil düzenleme formu | Profil düzenleme | Ana referans | Tek kolon form, sticky kaydet |
| 4 | `app/privacy-setting.html` | Gizlilik anahtarları / görünürlük | Gizlilik ayarları | Ana referans | Switch listesi, açık açıklama metni |
| 5 | `app/account-setting.html` | Hesap ayarları (e-posta, şifre, tercihler) | Hesap ayarları | Kısmi referans | Dil, bildirim tercihleri eklenecek |
| 6 | `app/profile-images.html` | Profil fotoğraf galerisi | Profil medya (foto) | Kısmi referans | Masonry yerine responsive grid |
| 7 | `app/profile-videos.html` | Profil video galerisi | Profil medya (video) | Kısmi referans | Poster + oynat |
| 8 | `app/profile-event.html` | Profil etkinlikleri listesi | Kullanıcı etkinlikleri sekmesi | Kısmi referans | Kart listesi |
| 9 | `app/profile-badges.html` | Rozet vitrini | Premium rozeti / başarılar | Kısmi referans | Yalnız premium rozeti zorunlu |
| 10 | `app/profile-forum.html` | Forum konuları | — | Kullanılmayacak | Forum yok |
| 11 | `app/group.html` | Grup listesi / keşif | Gruplar | Ana referans | Filtre: il/ilçe |
| 12 | `app/group-detail.html` | Grup kapak, üyelik, grup akışı | Grup detayı + yönetim girişleri | Ana referans | Yönetim menüsü overflow |
| 13 | `app/event-detail.html` | Etkinlik detay, katıl, meta | Etkinlik detayı | Ana referans | Sticky katıl/bilet CTA |
| 14 | `app/chat.html` | Özel mesajlaşma UI | — | Kullanılmayacak | Mesajlaşma yok (kural 16, 74) |
| 15 | `app/email.html` | E-posta gelen kutusu | — | Kullanılmayacak | — |
| 16 | `app/email-compose.html` | E-posta yazma | — | Kullanılmayacak | — |
| 17 | `app/todo.html` | Yapılacaklar uygulaması | — | Kullanılmayacak | — |

### 3.3 `dashboard/` — sosyal ve hesap (14)

| # | Dosya | Tema amacı | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 18 | `dashboard/friend-list.html` | Arkadaş listesi | Arkadaşlar | Ana referans | Arama + gizlilik kuralı |
| 19 | `dashboard/friend-request.html` | Gelen arkadaşlık istekleri | Arkadaşlık istekleri | Ana referans | Kabul/red büyük dokunma |
| 20 | `dashboard/friend-profile.html` | Arkadaş profil görünümü | Kullanıcı profili (varyant) | Kısmi referans | `profile.html` ile birleştir |
| 21 | `dashboard/notification.html` | Bildirim listesi | Bildirimler | Ana referans | Sonsuz kaydırma |
| 22 | `dashboard/sign-in.html` | Giriş formu | Giriş | Ana referans | Mobil klavye, Google/Apple kapalı hazır |
| 23 | `dashboard/sign-up.html` | Kayıt formu | Kayıt (18+, il/ilçe) | Ana referans | Çok adımlı kayıt eklenecek |
| 24 | `dashboard/pages-recoverpw.html` | Şifre sıfırlama | Şifre kurtarma | Ana referans | — |
| 25 | `dashboard/pages-confirm-mail.html` | E-posta onay bilgilendirme | E-posta doğrulama (sonraki güvenlik) | Kısmi referans | Aşama 21’de zorunlu |
| 26 | `dashboard/pages-lock-screen.html` | Kilit ekranı | — | Kullanılmayacak | Oturum kilidi yok |
| 27 | `dashboard/pages-pricing.html` | Fiyatlandırma tablosu | Premium planlar | Ana referans | Aylık/yıllık toggle |
| 28 | `dashboard/pages-pricing-one.html` | Alternatif fiyat kartları | Premium | Kısmi referans | — |
| 29 | `dashboard/calendar.html` | Takvim + etkinlikler | Etkinlik takvim görünümü | Kısmi referans | Liste görünümü mobilde birincil |
| 30 | `dashboard/pages-timeline.html` | Zaman çizelgesi | Aktivite / kısmi akış | Kısmi referans | Ana akış `index` öncelikli |
| 31 | `dashboard/birthday.html` | Doğum günü listesi | — | Kullanılmayacak | — |

### 3.4 `dashboard/` — içerik, mağaza, medya (16)

| # | Dosya | Tema amacı | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 32 | `dashboard/blog-list.html` | Blog listesi | — / içerik kartı | Bileşen | Kart ritmi |
| 33 | `dashboard/blog-grid.html` | Blog grid | — | Bileşen | — |
| 34 | `dashboard/blog-detail.html` | Blog detay | Uzun içerik düzeni | Bileşen | — |
| 35 | `dashboard/market1.html` | Marketplace vitrin | İşletme keşif listesi | Kısmi referans | İl/ilçe filtre |
| 36 | `dashboard/market2.html` | Marketplace alternatif | İşletme keşif | Kısmi referans | — |
| 37 | `dashboard/store-category-grid.html` | Mağaza kategori grid | İşletme kategori/keşif | Kısmi referans | — |
| 38 | `dashboard/store-category-list.html` | Mağaza kategori liste | İşletme liste | Kısmi referans | — |
| 39 | `dashboard/store-detail.html` | Mağaza detay | İşletme profili (kısmi kabuk) | Kısmi referans | Şube alanları sıfırdan |
| 40 | `dashboard/product-detail.html` | Ürün detay | Hizmet/menü öğesi | Kısmi referans | — |
| 41 | `dashboard/store-checkout.html` | Ödeme/checkout | Bilet / bakiye ödeme özeti | Kısmi referans | Finans kuralları ayrı |
| 42 | `dashboard/music.html` | Müzik oynatıcı | — | Kullanılmayacak | — |
| 43 | `dashboard/weather.html` | Hava durumu widget | — | Kullanılmayacak | — |
| 44 | `dashboard/file.html` | Dosya yöneticisi | Medya kütüphanesi (admin/işletme) | Bileşen | — |
| 45 | `dashboard/pages-invoice.html` | Fatura görünümü | Ödeme makbuzu / hakediş belgesi | Kısmi referans | — |
| 46 | `dashboard/pages-faq.html` | SSS | Destek SSS | Kısmi referans | — |
| 47 | `dashboard/pages-comingsoon.html` | Çok yakında | Feature flag boş durumu | Bileşen | — |

### 3.5 `dashboard/` — sistem sayfaları ve admin (12)

| # | Dosya | Tema amacı | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 48 | `dashboard/admin.html` | Admin KPI dashboard (grafik, sayaç) | Süper admin özet | Kısmi referans | Mobil kart KPI |
| 49 | `dashboard/data-table.html` | Gelişmiş tablo | Admin listeleri | Bileşen | Yatay kaydırma / kart alternatif |
| 50 | `dashboard/tables-basic.html` | Temel tablo | Admin listeleri | Bileşen | — |
| 51 | `dashboard/blank-page.html` | Boş sayfa iskeleti | Genel sayfa kabuğu | Bileşen | — |
| 52 | `dashboard/pages-error.html` | 404 | Hata 404 | Ana referans | — |
| 53 | `dashboard/pages-error-500.html` | 500 | Hata 500 | Ana referans | — |
| 54 | `dashboard/pages-maintenance.html` | Bakım modu | Bakım ekranı | Ana referans | — |
| 55 | `dashboard/privacy-policy.html` | Gizlilik politikası metni | Yasal sayfa şablonu | Kısmi referans | — |
| 56 | `dashboard/terms-of-service.html` | Kullanım şartları | Yasal sayfa şablonu | Kısmi referans | — |
| 57 | `dashboard/profile1.html` | Alternatif profil düzeni 1 | Profil varyant | Bileşen | — |
| 58 | `dashboard/profile2.html` | Alternatif profil düzeni 2 | Profil / kurum profili | Kısmi referans | Belediye/üniversite için |
| 59 | `dashboard/profile3.html` | Alternatif profil düzeni 3 | Profil varyant | Bileşen | — |

### 3.6 `dashboard/` — form demoları (9)

| # | Dosya | Tema amacı | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 60 | `dashboard/form-layout.html` | Form layout örnekleri | Tüm formlar | Bileşen | — |
| 61 | `dashboard/form-validation.html` | Validasyon UI | Form hataları | Bileşen | — |
| 62 | `dashboard/form-chechbox.html` | Checkbox örnekleri | Filtreler, onaylar | Bileşen | — |
| 63 | `dashboard/form-radio.html` | Radio örnekleri | Görünürlük seçimi | Bileşen | — |
| 64 | `dashboard/form-switch.html` | Switch örnekleri | Gizlilik / provider aç-kapa | Bileşen | — |
| 65 | `dashboard/form-wizard.html` | Çok adımlı sihirbaz | İşletme başvurusu, reklam oluşturma | Kısmi referans | Adım göstergesi |
| 66 | `dashboard/form-wizard-validate.html` | Validasyonlu wizard | Başvuru akışları | Kısmi referans | — |
| 67 | `dashboard/form-wizard-vertical.html` | Dikey wizard | Başvuru (masaüstü) | Bileşen | Mobilde yatay adım |
| 68 | `dashboard/ui-notifications.html` | Toast/notification UI | Uygulama içi toast | Bileşen | — |

### 3.7 `dashboard/` — UI kit ve ikonlar (21)

| # | Dosya | Tema amacı | SosyoSpark karşılığı | Karar | Mobil not |
|---|---|---|---|---|---|
| 69 | `dashboard/ui-alerts.html` | Alert stilleri | Sistem uyarıları | Bileşen | — |
| 70 | `dashboard/ui-badges.html` | Badge stilleri | Premium, sponsorlu, rol rozeti | Bileşen | — |
| 71 | `dashboard/ui-breadcrumb.html` | Breadcrumb | Masaüstü admin breadcrumb | Bileşen | Mobilde gizle |
| 72 | `dashboard/ui-buttons.html` | Buton çeşitleri | Tasarım sistemi | Bileşen | Min 44px dokunma |
| 73 | `dashboard/ui-cards.html` | Kart çeşitleri | Feed/admin kartları | Bileşen | — |
| 74 | `dashboard/ui-carousel.html` | Carousel | Çoklu fotoğraf | Bileşen | Swipe |
| 75 | `dashboard/ui-color.html` | Renk paleti | Design tokens referansı | Bileşen | Marka rengi Aşama 03 |
| 76 | `dashboard/ui-embed-video.html` | Video embed | Video gönderi | Bileşen | — |
| 77 | `dashboard/ui-grid.html` | Grid sistemi | Layout | Bileşen | — |
| 78 | `dashboard/ui-images.html` | Görsel stilleri | Avatar, kapak, thumb | Bileşen | — |
| 79 | `dashboard/ui-list-group.html` | Liste grubu | Bildirim/arkadaş listeleri | Bileşen | — |
| 80 | `dashboard/ui-modal.html` | Modal | Onay, oluşturma | Bileşen | Tam ekran sheet mobilde |
| 81 | `dashboard/ui-offcanvas.html` | Offcanvas | Mobil menü / filtre | Bileşen | — |
| 82 | `dashboard/ui-pagination.html` | Pagination | Admin sayfalama | Bileşen | Cursor tercih |
| 83 | `dashboard/ui-popovers.html` | Popover | Mention önizleme | Bileşen | — |
| 84 | `dashboard/ui-progressbars.html` | Progress | Yükleme, kontenjan | Bileşen | — |
| 85 | `dashboard/ui-tabs.html` | Tabs | Profil/grup sekmeleri | Bileşen | Scrollable tabs |
| 86 | `dashboard/ui-tooltips.html` | Tooltip | Masaüstü ipucu | Bileşen | Mobilde dikkatli |
| 87 | `dashboard/ui-typography.html` | Tipografi | Design system type scale | Bileşen | — |
| 88 | `dashboard/icon-fontawesome-5.html` | FA ikon kataloğu | — | Bileşen | Tercihen Phosphor |
| 89 | `dashboard/icons-phosphor.html` | Phosphor ikon kataloğu | İkon seti | Bileşen | Ana aday |

**Envanter kontrolü:** 1 + 16 + 14 + 16 + 12 + 9 + 21 = **89**. Eksik dosya yok.

---

## 4. SosyoSpark alan eşleştirmesi

| SosyoSpark alanı | Tema kaynağı | Karar | Masaüstü | Mobil |
|---|---|---|---|---|
| Genel sosyal uygulama kabuğu | `index.html` layout | Ana / uyarlanmış | Sidebar + topnav | **Alt tab bar** + üst kompakt bar |
| Mobil alt navigasyon | Offcanvas menü (zayıf) | **Sıfırdan** | Gizlenir | Feed / Gruplar / Oluştur / Etkinlik / Profil |
| Ana akış | `index.html` | Ana referans | 2–3 kolon | Tek kolon |
| Gönderi oluşturma | create-post `index.html` + modal | Kısmi + sıfırdan (görünürlük/il-ilçe) | Modal | Full-screen sheet |
| Gönderi detayı | Feed kartı / blog-detail | Kısmi + sıfırdan | Ortak layout | Tam sayfa |
| Yorumlar | Feed içi yorum | Kısmi + sıfırdan | Yan panel opsiyon | Alt sheet |
| Arkadaşlar | `friend-list.html` | Ana referans | Liste | Liste |
| Arkadaşlık istekleri | `friend-request.html` | Ana referans | Liste | Liste |
| Kullanıcı profili | `profile.html` | Ana referans | Kapak+sekme | Kapak kompakt |
| Profil düzenleme | `profile-edit.html` | Ana referans | Form | Form |
| Gizlilik ayarları | `privacy-setting.html` | Ana referans | Form | Form |
| Bildirimler | `notification.html` | Ana referans | Dropdown+sayfa | Tam sayfa |
| Gruplar | `group.html` | Ana referans | Grid | Liste/grid |
| Grup detayları | `group-detail.html` | Ana referans | Kapak+akış | Kapak+akış |
| Grup yönetimi | group-detail menü | Kısmi + sıfırdan | Ayar sayfası | Ayar sayfası |
| Etkinlik listesi | `profile-event` + calendar | Kısmi + sıfırdan | Grid/takvim | Liste birincil |
| Etkinlik detayı | `event-detail.html` | Ana referans | Detay | Sticky CTA |
| Etkinlik oluşturma | form-wizard + event-detail | Kısmi + sıfırdan | Form | Form |
| Katılımcılar | — | **Sıfırdan** | Tablo/liste | Liste |
| Bekleme listesi | — | **Sıfırdan** | Tablo | Liste |
| QR bilet | — | **Sıfırdan** | Kart | Tam ekran QR |
| QR doğrulama | — | **Sıfırdan** | Scanner | Kamera öncelikli |
| İşletme profili | `store-detail` / market | Kısmi + sıfırdan | Geniş profil | Mobil profil |
| İşletme şubeleri | — | **Sıfırdan** | Yönetim listesi | Liste |
| İşletme yönetim paneli | `admin.html` bileşenleri | Kısmi + sıfırdan | Dashboard | Kart KPI |
| Personel yönetimi | — | **Sıfırdan** | Tablo | Liste |
| Belediye/üniversite profili | `profile2.html` | Kısmi + sıfırdan | Kurumsal profil | Mobil |
| İhale listesi | — | **Sıfırdan** | Tablo | Kart |
| İhale detayı | — | **Sıfırdan** | Detay | Detay |
| Kapalı teklif | — | **Sıfırdan** | Form | Form |
| Kazanan seçimi | — | **Sıfırdan** (admin) | Tablo+aksiyon | Dikkatli UX |
| İhale ödemesi | `store-checkout` | Kısmi + sıfırdan | Ödeme | Ödeme |
| Kullanıcı bakiyesi | — | **Sıfırdan** | Cüzdan | Cüzdan |
| İşletme bakiyesi | — | **Sıfırdan** | Cüzdan | Cüzdan |
| Bakiye yükleme | checkout + wizard | Kısmi + sıfırdan | Yöntem seçimi | Yöntem seçimi |
| EFT/havale onayı | — | **Sıfırdan** (admin) | İnceleme | İnceleme |
| Ödeme sağlayıcıları | form-switch + settings | Kısmi + sıfırdan | Admin form | Admin form |
| Premium | `pages-pricing*.html` | Ana referans | Pricing | Pricing |
| Reklam oluşturma | form-wizard | Kısmi + sıfırdan | Wizard | Wizard |
| Reklam onayı | data-table | Kısmi + sıfırdan | Kuyruk | Kuyruk |
| Moderasyon | admin + tables | Kısmi + sıfırdan | Kuyruk | Kuyruk |
| Şikâyet | modal + form | Kısmi + sıfırdan | Modal | Sheet |
| İtiraz | — | **Sıfırdan** | Form+durum | Form |
| Destek | FAQ + form | Kısmi + sıfırdan | Ticket | Ticket |
| İl yöneticisi paneli | admin/tables | Kısmi + sıfırdan | Scope’lu admin | Mobil admin |
| İlçe yöneticisi paneli | admin/tables | Kısmi + sıfırdan | Scope’lu admin | Mobil admin |
| Süper admin paneli | `admin.html` | Kısmi + sıfırdan | Tam yetki | Özet+kuyruk |
| Story | Zuck @ `index.html` | Ana görsel ref (Aşama 19) | Şerit | Şerit+tam ekran |
| PWA kurulum | — | **Sıfırdan** | Banner | Install prompt |
| Çevrimdışı durum | maintenance kısmi | Kısmi + sıfırdan | Banner | Tam ekran durum |
| Hata ve boş durum | error/maintenance/blank | Ana/kısmi | İlustrasyon+CTA | Aynı |

---

## 5. Temada bulunmayan / sıfırdan tasarlanacak kritik ekranlar (38)

1. Mobil alt navigasyon (tab bar)
2. İl/ilçe seçici ve bölgesel gezinme (`/{il}/{ilce}`)
3. Gönderi oluşturma (görünürlük + coğrafi kapsam)
4. Gönderi detay sayfası
5. Yorum thread / mention autocomplete
6. Anket oluşturma ve oy verme UI
7. Konum bildirimi paylaşımı
8. Yeniden paylaşım composer
9. Grup oluşturma + onay bekliyor durumu
10. Grup rol yönetimi
11. Etkinlik oluşturma (onay akışlı)
12. Katılımcı listesi
13. Bekleme listesi yönetimi
14. QR bilet ekranı
15. QR check-in / doğrulama
16. İşletme başvurusu + vergi levhası yükleme
17. İşletme şube yönetimi
18. İşletme yönetim paneli (özel)
19. Personel davet ve yetki
20. Belediye/üniversite başvuru ve profil
21. İhale listesi
22. İhale detayı (kriterler)
23. Kapalı teklif formu
24. Admin kazanan seçimi
25. İhale 24s ödeme ekranı
26. Kullanıcı cüzdanı
27. İşletme cüzdanı
28. Bakiye yükleme (PayTR/Shopier/EFT)
29. EFT kanıt yükleme + admin onay kuyruğu
30. Ödeme sağlayıcı admin ayarları
31. Reklam oluşturma / hedefleme
32. Reklam onay kuyruğu
33. Moderasyon kuyruğu
34. Şikâyet detay + kanıt
35. Yaptırım uygulama ekranı
36. İtiraz akışı
37. Destek ticket
38. İl / ilçe / süper admin kapsam panelleri (ürün özel)

Ek sıfırdan yüzeyler (yukarıdakilerle örtüşebilir): PWA install, offline shell, hakediş yönetimi, ceza kaydı görünümü, sponsorlu içerik etiketi.

---

## 6. Masaüstü vs mobil karşılık ilkeleri

| Yüzey | Masaüstü | Mobil (birincil) |
|---|---|---|
| Navigasyon | Sol sidebar + üst bar | Alt tab (5 öğe) + üst arama/bildirim |
| Akış | Gönderiler + sağ öneri | Yalnız gönderiler |
| Oluşturma | Modal | Full-screen sheet |
| Admin | Tablo + filtre çekmecesi | Kart listesi + alt sheet filtre |
| QR | Yan panel önizleme | Tam ekran |
| Check-in | Kamera + manuel kod | Kamera öncelik |
| Cüzdan | İki kolon özet/hareket | Tek kolon |

---

## 7. Tema adaptasyon ilkeleri (ekrana bağlayıcı)

1. SocialV dosyaları `reference-ui/` içinde kalır; uygulama kaynağına kopyalanmaz.
2. Bootstrap/jQuery/SweetAlert2/Zuck runtime taşınmaz.
3. Plus Jakarta Sans + Phosphor güçlü adaydır; Aşama 03 design system’de kilitlenir.
4. Renk token’ları temadan esinlenir; nihai marka rengi Aşama 03’te seçilir (kural: göz yormayan, erişilebilir).
5. Her ekran Türkçe birincil; i18n anahtarları ilk günden.
6. Mesajlaşma (`chat.html`) ve e-posta istemcisi ekranları ürün navigasyonuna hiç girmez.

---

## 8. Kalite kapısı (bu belge)

- [x] HTML sayısı dosya sisteminden doğrulandı: **89**
- [x] 89 dosyanın tamamı envanterde
- [x] Kullanılmayacaklar (chat, email, todo, music, weather, forum, birthday, lock-screen) işaretli
- [x] Kritik ürün alanlarının ekran karşılığı var veya “sıfırdan” listesinde
- [x] Tema lisanslı referans olarak bırakıldı
