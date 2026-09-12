# SosyoSpark — Aşama 03 Handoff

**Belge:** `07_PHASE_03_HANDOFF.md`  
**Aşama:** 03 / 03.1 — Mobil öncelikli tasarım sistemi ve PWA uygulama kabuğu  
**Durum:** REVIEW_REQUIRED

---

## 0. Aşama 03.1 — Mobil kabuk düzeltmeleri

Aşama 03 yapısı korunarak yalnızca mobil uygulama kabuğu iyileştirildi:

- Üst bar: marka solda, bildirim/profil sağda; il/ilçe ana satırdan çıkarıldı
- İl/ilçe: üst barın altında ince, dokunulabilir ikinci satır (tablet/masaüstünde satır içi konum düğmesi)
- İçerik üst boşluğu: sticky topbar ile başlık arasında güvenli boşluk; safe-area top dikkate alınır
- Alt navigasyon: ≥44×44 dokunma alanı, okunabilir etiket, sade aktif durum, 320 px’de taşmama, safe-area bottom
- Yatay içerik boşluğu mobil: 12–16 px; kartlar kenara yapışmaz
- Masaüstü/tablet düzeni korundu (≥768: tek satır topbar + yan nav)

**Next.js geliştirme göstergesi:** Development sırasında görünen Next.js Dev Tools / route göstergesi ürün bileşeni değildir. Uygulama koduyla gizlenmemelidir; yalnız `next dev` ortamına aittir ve üretim build’inde yer almaz.

Doğrulama genişlikleri: 320, 390, 430, 768, 1440.

---

## 1. Tasarım yaklaşımı

SosyoSpark için framework-dışı, token tabanlı `@sosyospark/ui` paketi kuruldu. Görsel dil SocialV’nin sosyal medya yerleşim alışkanlıklarından esinlenir; runtime tema (Bootstrap/jQuery/CSS toplu import) taşınmaz. Renkler sakin teal marka + nötr canvas; tipografi Plus Jakarta Sans; açık tema varsayılandır. Dark mode token’ları CSS seviyesinde hazırdır, kullanıcı ayarı yoktur.

## 2. SocialV’den referans alınan kalıplar

- Üç kolonlu masaüstü sosyal kabuk (sol nav / akış / sağ öneriler)
- Üst bar: marka, konum, arama, bildirim, profil
- Kartlı içerik yoğunluğu ve avatar dili
- Mobilde tek kolon + yoğun navigasyon ihtiyacı

## 3. Doğrudan taşınmayan tema bağımlılıkları

- jQuery / Bootstrap JS / tema HTML
- `libs.min.css` / `socialv.css` toplu import
- SocialV logo, demo kullanıcı ve demo içerikler
- SweetAlert2, select2, Zuck, ApexCharts, tema customizer

## 4. Tasarım tokenları

CSS custom properties (`packages/ui/src/styles/tokens.css`):

- Renkler (brand, surface, text, border, status)
- Radius, gölge, spacing, tipografi
- z-index, transition süreleri, container genişlikleri
- Mobil safe-area (`env(safe-area-inset-*)`)
- Dark token hazırlığı (`--ss-dark-*`)

## 5. UI bileşenleri (`@sosyospark/ui`)

Button, IconButton, LinkButton, Card, Surface, Avatar, Badge, Input, Textarea, Select, Checkbox, Radio, Switch, Tabs, Separator, Tooltip, Dialog, BottomSheet, Drawer, DropdownMenu, Skeleton, Spinner, EmptyState, ErrorState, StatusDot, VisuallyHidden.

Erişilebilirlik: semantik HTML, label bağlantıları, focus görünümü, klavye, Dialog/Sheet focus trap + Escape, icon-only `aria-label`, `prefers-reduced-motion`.

## 6. Responsive breakpoint davranışları

| Band       | Davranış                                                                                           |
| ---------- | -------------------------------------------------------------------------------------------------- |
| ≤767px     | İki satırlı topbar (marka/aksiyonlar + konum satırı), tek kolon, sabit alt nav, arama bottom sheet |
| 768–1023px | Tek satır topbar (konum satır içi), daraltılmış sol nav, alt nav gizli, sağ sütun gizli            |
| ≥1024px    | Tam sol nav + merkez + sağ yardımcı sütun                                                          |
| 1440px     | Geniş container padding                                                                            |

Doğrulama hedefleri: 320, 390, 430, 768, 1440 (smoke); ayrıca 360 / 1024 görsel kontrol.

## 7. Mobil alt navigasyon

Ana Sayfa · Keşfet · Oluştur · Etkinlikler · Profil

Placeholder davranış; `aria-current` ile aktif öğe. Dokunma alanı en az 44×44 px. “Oluştur” hafif görsel ayrım (renk/arka plan), abartılı FAB değil. 320 px’de beş öğe taşmaz; içerik `padding-bottom` ile alt nav’ın altında kalmaz.

## 8. Route ve locale

| Yol                     | Dil                                       |
| ----------------------- | ----------------------------------------- |
| `/antalya/muratpasa`    | TR (prefix yok)                           |
| `/en/antalya/muratpasa` | EN                                        |
| `/de/antalya/muratpasa` | DE                                        |
| `/offline`              | Çevrimdışı kabuk                          |
| `/`                     | Aşama 02 altyapı status sayfası (korundu) |

Mesaj kataloğu: `apps/web/src/features/locale/messages.ts`. Geçersiz 2 harfli locale prefix güvenli şekilde karşılanır; `/tr/...` prefix’siz URL’ye yönlendirilir. `html[lang]` TR varsayılan; EN/DE sayfalarında güncellenir.

## 9. PWA manifest

`public/manifest.webmanifest`

- name / short_name: SosyoSpark
- display: standalone
- orientation: portrait-primary
- theme_color / background_color marka ile uyumlu
- any + maskable ikonlar (`public/icons/`)

## 10. Service worker cache sınırları

`public/sw.js` sürüm: `sosyospark-shell-v1`

**Cache’e alınabilir:** offline sayfası, manifest, PWA ikonları (precache listesi).

**Cache’e alınmaz:** `/api/*`, authenticated cevaplar, feed/profil/bildirim/finans, admin, QR, ödeme, özel belgeler. Network cevapları kontrolsüz yazılmaz. Eski `shell-*` cache’leri activate’te silinir. Development’ta SW register edilmez; mevcut kayıtlar temizlenir.

## 11. Offline davranışı

Navigate başarısız olursa `/offline` fallback. Offline sayfa kabuk mesajı + önizlemeye dönüş linki sunar. Offline create yok.

## 12. Test sonuçları

Hedefli Aşama 03 testleri — hepsi geçti:

1. UI smoke render (`@sosyospark/ui`)
2. Button klavye / disabled / loading
3. Dialog focus + Escape geri dönüş
4. App shell render
5. Mobil alt navigasyon
6. Locale route/message
7. Manifest doğrulama
8. SW `/api/` cache yasağı
9. Offline sayfa render
10. Readiness hata → kabuk çökmez
11. 320/390/430/768/1440 responsive smoke (`smoke:responsive`) — yatay taşma yok; body padding alt nav’ı temizler; main topbar altına binmez; mobil yatay padding 12–16 px
12. Klavye: skip-to-content → `main`; alt nav Enter ile `aria-current`
13. Konum kontrolü ayrı `button` (erişilebilir ad: Konum / Location / Standort)

Ayrıca: `pnpm format:check`, `lint`, `typecheck`, `test:unit`, `test:integration`, `build`, `check` yeşil.

## 13. Erişilebilirlik kontrolleri

- Landmark’lar + tek `main`
- Skip-to-content
- Heading hiyerarşisi
- Klavye navigasyonu / görünür focus
- `aria-current` (nav)
- Icon button accessible name
- Form label
- Modal focus trap
- `prefers-reduced-motion`
- Kontrast (teal/neutral token’lar)
- Safe-area ve dar ekran taşmama

## 14. Bilinen sınırlamalar

- İl/ilçe doğrulaması ve DB yok; slug’lar tasarım kabuğu için kabul edilir
- Navigasyon öğeleri ürün ekranı açmaz
- Gerçek feed / oluşturma / bildirim yok
- Dark mode kullanıcı ayarı yok
- Push, background sync, user-scoped offline cache yok (Aşama 20)
- Tam i18n framework yok; merkezi mesaj kataloğu iskeleti var

## 15. Aşama 04’e geçiş şartları

1. Bu handoff REVIEW onayı
2. Mobil kabuk ve tasarım sistemi görsel/erişilebilirlik onayı
3. `pnpm check` ve hedefli Aşama 03 testleri yeşil
4. PWA shell-only cache kurallarının korunduğu doğrulanmış

**Aşama 04 kesin kapsamı:** e-posta/şifre auth, session cookie, temel profil başlangıcı; OAuth ve ürün domain özellikleri hariç.
