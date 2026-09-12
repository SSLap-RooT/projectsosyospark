# SosyoSpark — Aşamalı Geliştirme Planı

**Belge:** `04_IMPLEMENTATION_ROADMAP.md`
**İlke:** Her aşama küçük, tarayıcıdan doğrulanabilir dikey dilimdir. Aşamalar birleştirilmez. Full E2E yalnız büyük kilometre taşlarında.

**Kilometre taşları (full regresyon / geniş E2E):** Aşama 08 sonu, 14 sonu, 18 sonu, 21 sonu.

---

## Ortak şablon alanları

Her aşamada aşağıdakiler zorunludur. Tekrarları kısaltmak için ortak mobil kabul:

- Birincil akış tek elle kullanılabilir
- Dokunma hedefi ≥44px
- Safe-area uyumu
- Loading / boş / hata / yetkisiz durumları
- TR metin; i18n anahtarları mevcut

---

## Aşama 01 — Ürün, tema ve mimari analizi

| Alan | İçerik |
|---|---|
| Amaç | Kapsamı ve mimariyi dondurmak |
| Dahil | Şartname doğrulama, 89 HTML envanteri, 5 mimari belge |
| Hariç | Uygulama kodu, paket, DB, Docker |
| Ekranlar | Yok (belge) |
| Backend / veri / migration | Yok |
| Güvenlik | Tehdit modeli belgede |
| Testler | Belge kalite kontrol listesi |
| Mobil kabul | Tema mobil sorunları belgelendi |
| Manuel senaryo | Belgeleri gözden geçir |
| Tamamlanma | 5 belge + son rapor |
| Sonraki şart | REVIEW_REQUIRED onayı / Aşama 02 kickoff |

---

## Aşama 02 — Repository ve geliştirme altyapısı

| Alan | İçerik |
|---|---|
| Amaç | Monorepo + local dependency stack + CI iskeleti ayakta |
| Dahil | pnpm monorepo; Turborepo; strict TypeScript; Next.js web iskeleti; NestJS API iskeleti; BullMQ worker iskeleti; ortak config + Zod env doğrulaması; PostgreSQL; Redis; MinIO; Mailpit; Docker Compose local stack; `/health/live`; `/health/ready`; lint; typecheck; unit test altyapısı; API health integration testi; temel GitHub Actions CI; secretsiz `.env.example`; Drizzle bağlantı/config ve migration **tooling** doğrulaması (migrate apply yok) |
| Hariç | Ürün tablosu; **migration dosyası yok**; auth; ürün UI; SocialV bileşen uygulaması; ödeme kodu |
| Ekranlar | Mobil uyumlu çok basit altyapı durumu ekranı (health/status) |
| Backend | NestJS health only; same-origin `/api` proxy hazırlığı belgelenir/iskelette |
| Veri | DB bağlantısı doğrulanır; ürün şeması yok |
| Migration | **Oluşturulmaz** (forward-only; ilk gerçek migration Aşama 04+) |
| Güvenlik | `.env.example` secretsiz; `/reference-ui` gitignore |
| Testler | Unit runner + API health integration |
| Mobil kabul | Status ekranı dar ekranda okunur |
| Manuel | `docker compose up` → live/ready 200; web status sayfası açılır |
| Tamamlanma | Geliştirici local stack’i ayağa kaldırır; CI smoke geçer |
| Sonraki şart | Health yeşil; migration üretilmemiş olduğu doğrulanır |

---

## Aşama 03 — Mobil/PWA kabuğu ve tasarım sistemi

| Alan | İçerik |
|---|---|
| Amaç | SocialV görsel dilinden token’lı tasarım sistemi + mobil kabuk |
| Dahil | `packages/ui`; tipografi (Plus Jakarta aday); renk token; alt tab bar; üst bar; boş layoutlar; manifest + SW; offline shell ekranı; PWA install prompt iskeleti |
| **PWA cache** | SW yalnız app shell + güvenli statik dosyaları cache eder; authenticated `/api` cevapları Cache Storage’a yazılmaz; feed/profil/bildirim/finans ortak cache’e alınmaz; finans/özel belge/admin/QR secret/ödeme asla cache’lenmez; eski SW kontrollü temizlenir |
| Hariç | Gerçek feed verisi; kullanıcı-içerik offline cache (Aşama 20); Bootstrap/jQuery taşıma |
| Ekranlar | App shell, offline (shell-only), install banner, placeholder sekmeler |
| Backend | Feature flag okuma opsiyonel |
| Veri | — |
| Migration | — |
| Güvenlik | CSP taslağı; private API cache yasağı |
| Testler | Bileşen smoke; Lighthouse PWA temel; SW’nin API JSON cache’lemediği doğrulanır |
| Mobil kabul | Alt nav sabit; safe-area; 320px genişlik |
| Manuel | “Ana Sayfa/Gruplar/Oluştur/Etkinlik/Profil” tab’ları gezinir (placeholder) |
| Tamamlanma | Tema runtime olmadan markalı kabuk; shell-only offline |
| Sonraki şart | Mobil kabuk onaylandı |

---

## Aşama 04 — E-posta/şifre auth ve profil başlangıcı

| Alan | İçerik |
|---|---|
| Amaç | Kayıt, giriş, çıkış, temel profil |
| Dahil | Sign-up/in/out; Argon2id; session cookie; ad/soyad/username; doğum tarihi ≥18; profil görüntüleme iskeleti; şifre reset iskeleti |
| Hariç | OAuth aktif; e-posta zorunlu doğrulama; gizlilik advanced; konum |
| Ekranlar | Kayıt, giriş, çıkış, profil (minimal), recover password |
| Backend | Identity + Users + Profiles create |
| Veri | users, credentials, sessions, profiles |
| Migration | Auth/profil tabloları |
| Güvenlik | Rate limit login; CSRF; HttpOnly cookie `Path=/`; Secure staging/prod; SameSite=Lax; host-only |
| Testler | Register/login/logout integration |
| Mobil kabul | Formlar mobil klavye ile kullanılabilir |
| Manuel | Yeni kullanıcı kaydolur, giriş yapar, çıkar |
| Tamamlanma | Oturumlu kabuk |
| Sonraki şart | Auth akışı tarayıcıda yeşil |

---

## Aşama 05 — İl/ilçe seçimi ve bölgesel gezinme

| Alan | İçerik |
|---|---|
| Amaç | Coğrafi model ve URL |
| **Önkoşul** | **RLS güvenlik spike tamamlanmış ve ADR-024 kararı kilitlenmiş olmalı** (RLS ek katman: evet/hayır) |
| Dahil | İl/ilçe seed; kayıtta seçim; TR `/antalya/muratpasa`, EN `/en/...`, DE `/de/...`; varsayılan ilçe; aynı ilde ilçe gezme; 30gün kuralı; ViewerScope zorunlu repository; başka il negatif testler |
| Hariç | Feed içerikleri |
| Ekranlar | Konum seçici, konum değiştir, ilçe switcher |
| Backend | Locations; merkezi geo policy/query builder; controller ham geo SQL yok |
| Veri | provinces, districts, user_locations, location_change_logs; FK+index |
| Migration | Location tables + seed (gerçek domain migration) |
| Güvenlik | Geo zorunlu; admin bypass auditli ayrı policy; RLS kararına göre ek katman |
| Testler | Cross-province deny integration zorunlu; 30gün unit |
| Mobil kabul | Konum switcher tek elle |
| Manuel | Antalya/Muratpaşa → Kepez; İzmir engeli |
| Tamamlanma | URL + izolasyon iskeleti |
| Sonraki şart | Geo negatif testleri yeşil; RLS kararı belgede |

---

## Aşama 06 — Gönderi oluşturma ve kronolojik ana akış

| Alan | İçerik |
|---|---|
| Amaç | Metin gönderi + kronolojik feed |
| Dahil | Text post; visibility seçenekleri; geo scope; feed chronological; boş durum |
| Hariç | Medya, yorum, beğeni, mention, anket |
| Ekranlar | Feed, create sheet, post detay (metin) |
| Backend | Posts create/list/get + visibility∩geo |
| Veri | posts |
| Migration | posts |
| Güvenlik | Visibility enforcement tests |
| Testler | Feed isolation; visibility matrix |
| Mobil kabul | Create sheet; sonsuz kaydırma temel |
| Manuel | İki kullanıcı aynı/farklı il; akış doğrulama |
| Tamamlanma | Metin sosyal çekirdek |
| Sonraki şart | Feed kuralları doğrulandı |

---

## Aşama 07 — Medya, yorum, beğeni, mention, repost

| Alan | İçerik |
|---|---|
| Amaç | Zengin sosyal etkileşim |
| Dahil | Foto çoklu; video upload+worker; comments; likes; mentions; hashtags; repost; poll; location share UI |
| Hariç | Story; mesajlaşma |
| Ekranlar | Composer gelişmiş, yorum sheet, medya görüntüleyici, anket |
| Backend | Media intents; Comments; Reactions; Polls; Mentions |
| Veri | media_*, comments, reactions, polls, mentions |
| Migration | ilgili tablolar |
| Güvenlik | Mime/size; signed upload; malware hook stub |
| Testler | Upload pipeline; reaction idempotency |
| Mobil kabul | Thumb-friendly like/comment; swipe gallery |
| Manuel | Foto+video gönder; yorum; mention bildirimi in-app |
| Tamamlanma | Sosyal etkileşim paketi |
| Sonraki şart | Medya ready durumu görülür |

---

## Aşama 08 — Arkadaşlık ve takip

| Alan | İçerik |
|---|---|
| Amaç | İlişki grafı |
| Dahil | Friend request/accept; list privacy; block/mute temel; business/org follow (org yoksa stub); friends-only visibility canlı |
| Hariç | Chat |
| Ekranlar | Arkadaşlar, istekler, takip butonu |
| Backend | Friendships, Follows, Blocks/Mutes |
| Veri | friendships, follows, blocks, mutes |
| Migration | relation tables |
| Güvenlik | Block enforcement on feed/profile actions |
| Testler | Friendship lifecycle; friends visibility |
| Mobil kabul | Kabul/red büyük buton |
| Manuel | İstek gönder/kabul; arkadaşsız içerik gizlenir |
| Tamamlanma | İlişki modeli |
| Sonraki şart | **E2E kilometre taşı #1** |

---

## Aşama 09 — Gruplar

| Alan | İçerik |
|---|---|
| Amaç | Gruplar + onay + roller |
| Dahil | Create pending; admin approve; join; roles; group posts; premium limit stub |
| Hariç | Özel grup (yok) |
| Ekranlar | Grup listesi, detay, yönetim, onay kuyruğu (admin) |
| Backend | Groups |
| Veri | groups, members, approvals |
| Migration | groups* |
| Güvenlik | Role checks |
| Testler | Pending not listed public; role assign |
| Mobil kabul | Grup kartları |
| Manuel | Kullanıcı grup açar; admin onaylar; üye gönderi |
| Tamamlanma | Grup çekirdeği |
| Sonraki şart | Onay akışı yeşil |

---

## Aşama 10 — Etkinlikler, katılım, bekleme listesi

| Alan | İçerik |
|---|---|
| Amaç | Ücretsiz etkinlik yaşam döngüsü |
| Dahil | Create+approval matrix; capacity; join; waitlist; participants public list; cancel free; calendar/list |
| Hariç | Ücretli, QR, ihale |
| Ekranlar | Liste, detay, oluştur, katılımcılar, bekleme |
| Backend | Events, Participations, Waitlists |
| Veri | events*, participations, waitlists |
| Migration | events* |
| Güvenlik | Business cannot create |
| Testler | Approval matrix; waitlist promote |
| Mobil kabul | Sticky join CTA |
| Manuel | Kontenjan 1; ikinci waitlist; ayrılınca yükseltme |
| Tamamlanma | Ücretsiz etkinlik |
| Sonraki şart | Matris testleri yeşil |

---

## Aşama 11 — İşletme, şube, personel, doğrulama

| Alan | İçerik |
|---|---|
| Amaç | İşletme/kurum onboarding |
| Dahil | Başvuru; vergi levhası private upload; şube=ayrı profil; personel davet; belediye/üniversite başvuru; admin onay; public işletme profili; follow bağlama |
| Hariç | İhale, reklam ödeme |
| Ekranlar | Başvuru wizard, belge yükleme, şube yönetimi, personel, kurum profili, admin doğrulama |
| Backend | Businesses, Branches, Organizations, Staff, Media private |
| Veri | businesses*, orgs*, staff*, tax_documents |
| Migration | business domain |
| Güvenlik | Private doc ACL + audit access |
| Testler | Unapproved cannot… (flags); staff permission |
| Mobil kabul | Wizard adımları |
| Manuel | Şube başvur; admin onayla; personel davet |
| Tamamlanma | Doğrulanmış işletme |
| Sonraki şart | Belge erişim audit’i var |

---

## Aşama 12 — Admin ihalesi ve kapalı teklifler

| Alan | İçerik |
|---|---|
| Amaç | Kapalı ihale |
| Dahil | **Yalnız `super_admin`** auction create / award / re-award; criteria; eligible bid; hidden bids; 24h deadline job; penalty on timeout |
| Hariç | Gerçek para (ödeme Aşama 13); `province_admin`/`district_admin` ihale oluşturma veya kazanan seçme; sahte wallet credit test double kullanılabilir |
| Ekranlar | İhale list/detay, teklif form, super_admin award, countdown |
| Backend | Auctions, Bids + scheduler; create/award permission = super_admin only |
| Veri | auctions, bids, awards, penalties |
| Migration | auction* |
| Güvenlik | Bid confidentiality; province/district admin create/award → 403 |
| Testler | Bidder cannot read others; deadline job; non-super_admin cannot create/award |
| Mobil kabul | Teklif formu |
| Manuel | İki işletme teklif; birbirini göremez; super_admin seçer; süre dolunca ceza |
| Tamamlanma | İhale state machine |
| Sonraki şart | Gizlilik + yetki testleri yeşil |

---

## Aşama 13 — Cüzdan, ledger, EFT, ödeme sağlayıcıları

| Alan | İçerik |
|---|---|
| Amaç | Finans omurgası |
| Dahil | Wallets; ledger append-only; topup PayTR/Shopier sandbox adapters; enable/disable; EFT claim+approve; idempotency; no P2P; no withdraw; TL kuruş |
| Hariç | Ücretli bilet (14) |
| Ekranlar | Kullanıcı/işletme cüzdan, yükleme, EFT kanıt, admin EFT kuyruk, provider settings |
| Backend | Wallets, Ledger, Payments, Providers, BankTransfers |
| Veri | wallets, ledger_*, payment_*, provider_configs, bank_transfers |
| Migration | finance* |
| Güvenlik | Webhook sig; idempotency; audit admin credit |
| Testler | Double webhook; ledger balance; forbid direct wallet update |
| Mobil kabul | Cüzdan özeti |
| Manuel | Sandbox topup; EFT onay; bakiye doğru |
| Tamamlanma | Para güvenli akar |
| Sonraki şart | Finans invariant testleri yeşil |

---

## Aşama 14 — Ücretli etkinlik, QR, check-in, hakediş

| Alan | İçerik |
|---|---|
| Amaç | Bilet ekonomisi |
| Dahil | Admin paid event + business share; purchase from wallet; QR issue; check-in single-use; forced cancel refund to wallet; settlement mark paid |
| Hariç | Push |
| Ekranlar | Bilet satın al, QR, scanner, hakediş admin |
| Backend | Tickets, CheckIn, settlements + ledger |
| Veri | tickets, checkins, settlements |
| Migration | tickets* |
| Güvenlik | QR replay tests; staff-only validate |
| Testler | Single-use; refund reversal ledger |
| Mobil kabul | QR tam ekran; scanner |
| Manuel | Satın al → QR → okut → tekrar okut fail; zorunlu iptal iade |
| Tamamlanma | Ücretli etkinlik uçtan uca |
| Sonraki şart | **E2E kilometre taşı #2** |

---

## Aşama 15 — Premium

| Alan | İçerik |
|---|---|
| Amaç | Abonelik |
| Dahil | Monthly/yearly; badge; group limit; media limit; admin prices/limits; pay from wallet |
| Hariç | Feed boost (yasak) |
| Ekranlar | Pricing, subscribe, badge on profile |
| Backend | Premium |
| Veri | plans, subscriptions |
| Migration | premium* |
| Güvenlik | Limit enforcement server-side |
| Testler | Limit gates |
| Mobil kabul | Pricing cards |
| Manuel | Premium al; grup kotası artar |
| Tamamlanma | Premium canlı |
| Sonraki şart | Limit testleri yeşil |

---

## Aşama 16 — Reklam

| Alan | İçerik |
|---|---|
| Amaç | Yerel reklam |
| Dahil | Business create ad; province/district target; date range fixed price; admin approve; charge business wallet; sponsored label in feed |
| Hariç | Kullanıcı reklamı |
| Ekranlar | Ad wizard, admin queue, sponsored card |
| Backend | Advertising |
| Veri | advertisements* |
| Migration | ads* |
| Güvenlik | Only approved business; geo target enforce |
| Testler | Charge on approve; visibility geo |
| Mobil kabul | Sponsorlu kart net etiketli |
| Manuel | Reklam oluştur; onayla; hedef ilçede gör |
| Tamamlanma | Reklam döngüsü |
| Sonraki şart | Sponsorlu etiket zorunlu |

---

## Aşama 17 — Moderasyon, şikâyet, yaptırım, itiraz, destek

| Alan | İçerik |
|---|---|
| Amaç | Güven ve destek |
| Dahil | Reports tüm tipler; cases; warn/restrict/temp/perm; appeals; support tickets; spam heuristics; block/mute tamamla; tek şikâyet ≠ ban |
| Hariç | Otomatik kalıcı ban |
| Ekranlar | Şikâyet sheet, mod kuyruk, yaptırım, itiraz, destek |
| Backend | Moderation, Reports, Sanctions, Appeals, Support |
| Veri | reports, cases, sanctions, appeals, tickets |
| Migration | moderation* |
| Güvenlik | Scope’lu mod; audit decisions |
| Testler | Escalation; appeal overturn |
| Mobil kabul | Şikâyet 2 dokunuş |
| Manuel | Şikâyet et; uyarı ver; itiraz et |
| Tamamlanma | Güven sistemi |
| Sonraki şart | Audit zorunluluğu kanıtı |

---

## Aşama 18 — İl/ilçe yöneticisi ve süper admin panelleri

| Alan | İçerik |
|---|---|
| Amaç | Yönetim yüzeyleri |
| Dahil | Super admin: atamalar, settings, providers, prices; province/district scoped queues; dashboards |
| Hariç | Story; push |
| Ekranlar | 3 panel (super/province/district) |
| Backend | Role assignment APIs; scoped list endpoints |
| Veri | role_assignments |
| Migration | admin helpers |
| Güvenlik | Scope isolation tests hard |
| Testler | District admin cannot touch other district |
| Mobil kabul | Admin kuyrukları mobilde kart |
| Manuel | İl admin yalnız kendi ili görür |
| Tamamlanma | Yönetim tamam |
| Sonraki şart | **E2E kilometre taşı #3** |

---

## Aşama 19 — Story

| Alan | İçerik |
|---|---|
| Amaç | Hikâyeler |
| Dahil | 24s story; create; view; feed strip; Zuck görsel referans; geo rules |
| Hariç | Story DM |
| Ekranlar | Story strip, creator, fullscreen viewer |
| Backend | Stories modülü |
| Veri | stories, story_views |
| Migration | stories* |
| Güvenlik | Geo + block |
| Testler | Expiry job |
| Mobil kabul | Tam ekran swipe |
| Manuel | Story ekle; 24s sonra düş |
| Tamamlanma | Story canlı |
| Sonraki şart | Expiry doğrulandı |

---

## Aşama 20 — Push, sosyal girişler, ileri PWA

| Alan | İçerik |
|---|---|
| Amaç | İleri istemci yetenekleri |
| Dahil | Web Push; Google/Apple enable path (flag); **kullanıcı-scope’lu offline içerik cache** (önceden görüntülenen uygun içerikler; namespace=`userId`); logout/hesap değişimi/yaptırım/session revoke’ta ilgili cache temizliği; update prompt; install UX |
| Hariç | Offline create (yasak); finans/özel belge/admin/QR secret/ödeme cevaplarının cache’lenmesi |
| Ekranlar | Bildirim izin, bağlı hesaplar, PWA update |
| Backend | push subscriptions; OAuth adapters activate |
| Veri | push_subscriptions, auth_identities |
| Migration | push/oauth |
| Güvenlik | OAuth state/nonce; push key mgmt; user-scoped cache isolation; revoke→purge |
| Testler | Provider flag off⇒hidden; push opt-in; logout cache purge; private API never in shared cache |
| Mobil kabul | Install + push permission akışı |
| Manuel | Flag açınca Google butonu; push test; logout sonrası offline kullanıcı verisi kalmaz |
| Tamamlanma | İleri PWA hazır |
| Sonraki şart | Flag’li doğrulama |

---

## Aşama 21 — Sertleştirme, performans, a11y, final test

| Alan | İçerik |
|---|---|
| Amaç | Prod öncesi kalite |
| Dahil | Security harden; email verification zorunlu; rate limit tune; a11y pass; performance budgets; backup restore drill; full E2E; threat retest; KVKK flows |
| Hariç | Yeni ürün özelliği |
| Ekranlar | Verify email; a11y düzeltmeleri |
| Backend | Hardening only |
| Veri | retention jobs |
| Migration | gerekirse index |
| Güvenlik | Pentest checklist; secret scan |
| Testler | **Full E2E + regresyon** |
| Mobil kabul | Lighthouse/a11y hedefleri |
| Manuel | Restore tatbikatı kanıtı |
| Tamamlanma | Release candidate |
| Sonraki şart | Go-live checklist imzalı |

---

## Alt aşama önerileri (birleştirmeden bölme)

Gerekirse (örnek):

- **13a** Ledger+wallet (manuel admin credit audit’li)
- **13b** EFT
- **13c** PayTR
- **13d** Shopier

Her alt dilim yine tarayıcıdan doğrulanır; numaralandırma `13a` olarak raporda belirtilir.

---

## Test stratejisi özeti

| Seviye | Ne zaman |
|---|---|
| Unit (policy, money, geo) | Her aşama |
| Integration (API+DB) | Her aşama |
| Hedefli browser | Her aşama kritik akış |
| Full E2E | 08, 14, 18, 21 |

---

## Aşama geçiş kapısı (evrensel)

1. İlgili ekranlar mobil+masaüstü açılır
2. Gerçek DB üzerinde çalışır
3. Yetki+geo sunucuda doğrulanır
4. Boş/yükleniyor/hata/yetkisiz vardır
5. Hedefli testler geçer
6. Kullanıcı tarayıcıdan kontrol eder
7. Açık kritik bug ile sonraki aşamaya geçilmez
