# SEO Rapor — 2026-11-03 Turu

**Tarih:** 2026-11-03
**Dal:** `fix/seo-audit-fixes` (worktree: `/opt/sosyospark/worktrees/deploy-runtime-coherence`)
**PR:** [#80](https://github.com/SSLap-RooT/projectsosyospark/pull/80) — merge edilmedi, deploy alınmadı
**Kapsam:** Denetimdeki kritik / yüksek / orta bulguların kaynağa karşı doğrulanması ve doğrulananların düzeltilmesi

Önceki turun kaydı `SEO_REPORT.md` dosyasında duruyor ve geçerliliğini koruyor. Bu belge yalnız bu turu kapsar.

## DEPLOY READY — evet

Gerekli testler ve build geçti (bkz. §5), PR açıldı ve CI'da bütün koşular başarılı (§6), açık kritik engel yok. Doğrulamalar üretim derlemesi üzerinde gerçek HTTP yanıtlarıyla da yapıldı (§5.1).

Kalan adımlar teknik engel değil, operatöre ait: merge, deploy, Cloudflare robots.txt ve GSC/Bing kaydı (§8). **Merge ve deploy bu turda yapılmadı.**

---

## 1. Çalışma zemini (canlıya dokunmadan)

Canlı uygulama `/opt/sosyospark/current` → `releases/20261103T134640Z-227e0a64847b/app` üzerinde duruyor ve systemd `sosyospark-web` (3000) + `sosyospark-api` (4000) tarafından servis ediliyor.

- `/opt/sosyospark/app` **eski ve kirli** (kullanıcıya ait değişiklikler var) — dokunulmadı.
- `origin/main`, canlı release'in `apps/web/src` ağacıyla **bayt bayt aynı** (0 fark). Dal noktası bu yüzden `origin/main`.
- Çalışma mevcut izole worktree'de yapıldı: node_modules hardlink (1.2 GB), yeniden kurulum yok — RAM/disk baskısı yaratılmadı.
- Kaynaklar boyunca izlendi: tepe değer ~3 GB kullanılabilir RAM, `/` %74 dolu. Ağır işler (test, build) paralel değil sırayla koşturuldu.
- Canlı release dizinine yazılan geçici `curl` çıktıları silindi.

---

## 2. Bulgu bazında karar

Her bulgu önce kaynağa ve/veya canlı yanıta karşı doğrulandı. Doğrulanamayan veya bu turda kapsam dışı bırakılanlar ayrıca işaretli.

| #   | Bulgu                                                                          | Doğrulama                                                                                 | Karar                                                        |
| --- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | `/de/kampanyalar` kampanya hub'ı için canonical — rota aslında `/de/kampagnen` | `public-metadata.ts` `campaigns.de` = `/de/kampanyalar`; `app/de/kampagnen` dizini mevcut | **Düzeltildi**                                               |
| 2   | `/en` ve `/de` ana sayfa yok, Türkçe sayfaya düşüyor                           | `app/en`, `app/de` altında `page.tsx` yok                                                 | **Düzeltildi**                                               |
| 3   | Altı yasal sayfada canonical yok                                               | `metadata` bloklarında `alternates` yok                                                   | **Düzeltildi**                                               |
| 4   | `<html lang>` 142 rotada sabit `tr`                                            | `layout.tsx:60` hardcoded; hreflang EN/DE sayfalarında `en`/`de` diyor                    | **Düzeltildi**                                               |
| 5   | `/tr` yönlendirmesi `https://localhost:3000/`e gidiyor                         | `nextUrl` nginx arkasında iç origin'i taşıyor                                             | **Düzeltildi**                                               |
| 6   | Desteklenmeyen iki harfli önek 500 dönüyor                                     | Rewrite hedefi https, sunucu http dinliyor → Next kendini dışarıdan çağırıyor             | **Düzeltildi**                                               |
| 7   | Kampanya `Offer`'ında `validThrough` / `availability` yok                      | `offerJsonLd` yalnız isim+açıklama+satıcı yazıyor                                         | **Düzeltildi**                                               |
| 8   | Site geneli `Organization` / `WebSite` şeması yok                              | Repo genelinde `WebSite` geçmiyor                                                         | **Düzeltildi**                                               |
| 9   | Sitemap'te koşullu istek desteği yok                                           | `route.ts` her istekte tam gövde dönüyor, `ETag` yok                                      | **Düzeltildi**                                               |
| 10  | Hub `lastmod`'u içerikten türetilmiyor                                         | Şehir/ilçe hub'ları tarih taşıyor, liste hub'ları taşımıyordu                             | **Düzeltildi**                                               |
| 11  | Etkinlik hub'ı bitmiş etkinlikleri canlı katıl düğmesiyle listeliyor           | `eventList` sorgusunda `starts_at` filtresi yok; başlık &quot;yaklaşan&quot;              | **Düzeltildi**                                               |
| 12  | GPTBot / ClaudeBot kapalı                                                      | `robots.ts` incelemesi                                                                    | **Açılmadı** — onay istenmedi, kullanıcı kararı              |
| 13  | Geçmiş etkinlikler                                                             | —                                                                                         | **Silinmedi** — yalnız hub'tan filtrelendi, kayıtlar duruyor |
| 14  | Fiyat / içerik / kelime sayısı                                                 | —                                                                                         | **Uydurulmadı**; `Offer`'a `price` eklenmedi                 |

---

## 3. Yapılan değişiklikler

### 3.1 Yönlendirme ve meta

- `features/seo/public-metadata.ts`: `campaigns.de` → `/de/kampagnen`.
- `features/seo/public-metadata.ts`: `HOME_PATH` + `buildHomeMetadata()` — üç dil için canonical, tam hreflang seti (`x-default` = `/`), OG/Twitter.
- `app/page.tsx` sadeleşti, gövde `features/public/public-home-route.tsx` içine taşındı; `app/en/page.tsx` ve `app/de/page.tsx` eklendi. Üçü de aynı sunucu gövdesini kullanıyor, oturumlu kabuk ve `PublicDetailGate` davranışı **aynen** korunuyor.
- Altı yasal sayfaya self-canonical: `hakkimizda`, `gizlilik`, `cerez-politikasi`, `mesafeli-satis-sozlesmesi`, `teslimat-ve-iade`, `yardim`.
- `middleware.ts`: locale yoldan çözülüp `x-locale` istek başlığıyla renderer'a veriliyor; `layout.tsx` `<html lang>` değerini buradan okuyor.

### 3.2 Middleware

- `publicOrigin()`: `x-forwarded-host` / `x-forwarded-proto` (yoksa `host` / `nextUrl` protokolü). `/tr` yönlendirmesi artık gerçek genel origin'e gidiyor.
- Bilinmeyen önek rewrite'ı `request.url` tabanlı — Next'in gerçekten hizmet verdiği origin, böylece rewrite iç kalıyor ve 404 dönüyor.

### 3.3 Yapılandırılmış veri

- `offerJsonLd()`: `validThrough` (kampanyanın `endsAt`), `availability` (`active` + süresi geçmemişse `InStock`, aksi `SoldOut`).
- `discountFromBenefitText()`: `benefitText` içindeki yüzdeyi ayıklar. Metinde yüzde yoksa `discount` alanı **hiç yazılmaz**; `price`/`priceCurrency` uydurulmaz.
- `siteJsonLd()`: `Organization` + `WebSite` düğümleri, kök layout'ta bir kez. `SearchAction` bilinçli olarak **yok**: `/kesfet` girişli bir akış, sorgu uç noktası değil ve `noindex`.
- Üç kampanya sayfası yeni alanları geçiyor.

### 3.4 Sitemap ve listeler

- `features/seo/hub-lastmod.ts`: hub'ın en yeni `updatedAt`'i; boş hub → `null` (etiket yazılmaz, tarih ödünç alınmaz).
- `app/sitemap.xml/route.ts`: `/en` ve `/de` ana sayfaları da ekleniyor. Türkçe ana sayfa öneksiz olduğu için statik listede EN/DE alternatiflerini taşıyamıyordu; üçü de kendi `<url>` düğümünde tam alternate setiyle listeleniyor. `/` statik listeden çıkarıldı (çift kayıt olmasın).
- `features/seo/etag.ts`: gövdeden zayıf `ETag` + RFC 9110 §13.1.2 zayıf karşılaştırma. Sitemap eşleşen `If-None-Match`'te **304** dönüyor. Oturum davranışı değişmedi.
- `public.service.ts` `eventList`: `and e.starts_at > now()`.

---

## 4. Testler

Her düzeltme için önce testin düzeltme olmadan kırmızıya düştüğü, sonra yeşile döndüğü görüldü.

**Yeni test dosyaları**

- `apps/web/src/middleware.test.ts` (11) — proxy başlıklarıyla yönlendirme, sorgu korunumu, `localhost` sızıntısı yok, `/es|/fr|/xx|/zz` → 404, rewrite hedefi tam olarak `http://localhost:3000/not-found-locale`, desteklenen yollar geçiyor, yönlendirmede CSP yok, `x-locale` doğru değer.
- `apps/web/src/app/sitemap.xml/route.test.ts` (5) — üç ana sayfanın da listelendiği, her birinin tam alternate setini taşıdığı, uydurma `lastmod` yazılmadığı, `If-None-Match` eşleşince 304 ve eski etiketle 200 dönüldüğü.
- `apps/web/src/features/seo/etag.test.ts` (5)
- `apps/web/src/features/seo/hub-lastmod.test.ts` (4)
- `apps/api/src/public/public-event-list.test.ts` (4)

**Genişletilen testler**

- `public-metadata.test.ts`: kampanya canonical'ı üç dilde gerçek rotaya, diğer üç hub'ın gerçek Almanca rotasına, ana sayfa canonical/hreflang/OG locale, `validThrough`, `availability`, indirim ayıklama (TR ondalık virgül dahil) ve &quot;yüzde yoksa alan yok / fiyat yok&quot;.
- `legal-pages.test.tsx`: altı yasal sayfanın canonical'ı.

---

## 5. Doğrulama sonuçları

| Komut               | Sonuç                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| Hedefli testler     | geçti                                                                                                          |
| `pnpm format:check` | temiz                                                                                                          |
| `pnpm lint`         | **0 hata**, 19 uyarı (hepsi önceden var olan `eslint-disable`/ref uyarıları)                                   |
| `pnpm typecheck`    | 12/12 görev başarılı                                                                                           |
| `pnpm test:unit`    | **639 test / 107 dosya, tamamı geçti**, çıkış kodu 0 (sitemap `route.test.ts` dahil)                           |
| `pnpm build`        | 8/8 görev başarılı, çıkış kodu 0. Sitemap değişikliğinden sonra `@sosyospark/web` build tekrar edildi, çıkış 0 |
| `git diff --check`  | temiz                                                                                                          |

`packages/ui`, `packages/contracts`, `packages/config`, `packages/database` dist'leri eksik olduğu için bir kez yeniden derlendi; bunlar kaynak değişikliği değil.

### 5.1 Üretim derlemesi üzerinde uçtan uca doğrulama

`next build` çıktısı ayrı bir portta (3100) ayağa kaldırılıp proxy başlıkları (`x-forwarded-host`, `x-forwarded-proto`) verilerek gerçek yanıtlar okundu. **Canlıya (port 3000) dokunulmadı**; yerel süreç iş bitiminde kapatıldı.

| Kontrol               | Beklenen                                       | Gerçek                                                    |
| --------------------- | ---------------------------------------------- | --------------------------------------------------------- |
| `/`, `/en`, `/de`     | üçü de 200                                     | 200 / 200 / 200                                           |
| `<html lang>`         | `tr` / `en` / `de`                             | `tr` / `en` / `de`                                        |
| Canonical             | `https://sosyospark.com` / `/en` / `/de`       | birebir eşleşti                                           |
| hreflang              | üç dilde tam set + `x-default`                 | üç ana sayfada da tam set                                 |
| `/tr` yönlendirmesi   | 307 → genel origin                             | `location: https://sosyospark.com/`                       |
| `/es`, `/xx`          | 404 (500 değil)                                | 404, 404                                                  |
| Sitemap `ETag`        | `W/"…"` başlığı                                | `etag: W/"4LXSah58…"`                                     |
| Sitemap koşullu istek | 304, gövde yok                                 | **304 Not Modified**                                      |
| Sitemap ana sayfaları | `/`, `/en`, `/de` üçü de                       | üçü de `<loc>` olarak mevcut                              |
| Site JSON-LD          | `Organization` + `WebSite`                     | ikisi de mevcut                                           |
| Kampanya `Offer`      | `validThrough`, `availability`, gerçek indirim | `2026-12-01T…`, `InStock`, `%20` — sayfadaki metinle aynı |
| Kampanya `price`      | **olmamalı**                                   | `"price"` alanı yok                                       |

---

## 6. CI

Her push iki koşu üretiyor (`push` ve `pull_request`). Dalın tüm koşuları:

| Commit    | Olay         | Sonuç     | Run           |
| --------- | ------------ | --------- | ------------- |
| `a3b0267` | push         | success   | `41722729659` |
| `a3b0267` | pull_request | success   | `41722823647` |
| `160450c` | push         | success   | `41728366780` |
| `160450c` | pull_request | success   | `41728378904` |
| `5db2f17` | push         | success   | `41732128815` |
| `5db2f17` | pull_request | success   | `41732135887` |
| `7759e2b` | push         | success   | `41736305809` |
| `7759e2b` | pull_request | success   | `41736312889` |
| `1e94a36` | push         | cancelled | `41739742264` |
| `1e94a36` | pull_request | cancelled | `41739749336` |
| `540a819` | push         | success   | `41740373963` |
| `540a819` | pull_request | success   | `41740380372` |
| `a006132` | push         | success   | `41743307267` |
| `a006132` | pull_request | success   | `41743315377` |

**Hiçbir koşu başarısız olmadı.** `1e94a36` için iki koşu `cancelled` durumda: bu commit yalnız rapor metnini düzeltiyordu ve ardından gelen push onları geçersiz kıldı (GitHub'ın eşzamanlılık davranışı), sonraki commit `540a819` aynı işi içeriyor ve o koşular başarılı.

Merge ve deploy yapılmadı.

---

## 7. Yapılmayanlar ve nedenleri

- **GPTBot / ClaudeBot açılmadı** — iş emri onay istiyordu, alınmadı.
- **Geçmiş etkinlikler silinmedi** — yalnız hub'tan filtrelendi.
- **`Offer`'a fiyat eklenmedi** — kampanyada fiyat alanı yok; yüzde dışında bir sayı uydurulmaz.
- **Sitemap'e statik sayfa `lastmod`'u eklenmedi** — sayfa başına gerçek zaman damgası yok.
- **Migration / veritabanı değişikliği yapılmadı.**
- **Cloudflare ayarına dokunulmadı.**
- **Merge ve production deploy yapılmadı** — deploy manuel.

---

## 8. Kullanıcı tarafında kalan manuel adımlar

1. PR #80 incelemesi ve merge.
2. Deploy (manuel).
3. Cloudflare Managed robots.txt'in kapatılması — origin'deki doğru `robots.txt` görünür olsun.
4. GSC ve Bing Webmaster Tools kaydı, sitemap gönderimi.
5. Deploy sonrası: `/en` ve `/de` ana sayfalarının 200 verdiği, `<html lang>` değerlerinin `en`/`de` olduğu, sitemap'in `ETag` döndürdüğü doğrulanmalı.

---

## 9. Geri dönüş

Altı commit, hepsi `fix/seo-audit-fixes` dalında ve `main`'e basılmadı:

| Commit    | İçerik                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------- |
| `a3b0267` | Yönlendirme/meta, middleware, yapılandırılmış veri, sitemap `lastmod` + `ETag`, etkinlik filtresi |
| `160450c` | Sitemap ana sayfaları + `route.test.ts` + bu turun raporu                                         |
| `5db2f17` | Rapor: CI ve build sonuçları                                                                      |
| `7759e2b` | Rapor: uçtan uca doğrulama ve DEPLOY READY hükmü                                                  |
| `1e94a36` | Rapor: test sayılarının düzeltilmesi                                                              |
| `540a819` | Rapor: CI ifadesinin koşu sayısından bağımsız hâle getirilmesi                                    |

**Kod değişikliği yalnız ilk iki commit'te**; son dördü yalnız belge. Yalnız kodu geri almak için `git revert 160450c a3b0267` yeterli, belgeler kalabilir. Toptan geri alma: `git revert 540a819 1e94a36 7759e2b 5db2f17 160450c a3b0267`.

Migration yok, veri silinmedi, `.env.local` commit edilmedi. Canlıya hiç dokunulmadı: çalışma izole worktree'de, doğrulama 3100 portunda yapıldı ve o süreç kapatıldı.
