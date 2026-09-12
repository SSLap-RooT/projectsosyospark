# SosyoSpark — Domain, Güvenlik ve Finans

**Belge:** `03_DOMAIN_SECURITY_FINANCE.md`
**Aşama:** 01
**Bağlı mimari:** Modüler monolit (`02_SYSTEM_ARCHITECTURE.md`)

---

## 1. Finansal değişmezler (zorunlu)

1. Hiçbir bakiye doğrudan artırılıp azaltılmaz.
2. Her bakiye değişimi ledger kaydı üretir.
3. Her finansal işlem benzersiz ve idempotent olmalıdır.
4. Tutarlar kuruş cinsinden tam sayı tutulmalıdır (`BIGINT`).
5. Finansal kayıt geçmişi silinmemelidir.
6. İptaller ters işlem (reversal / compensating entry) ile yapılmalıdır.
7. Webhook tekrarları çift bakiye oluşturamaz.
8. Admin işlemleri audit kaydı olmadan yapılamaz.
9. Aynı QR bilet iki kez kullanılamaz.
10. Kapalı teklif erişimi backend seviyesinde korunmalıdır.

**Uygulama kuralları:**

- Kullanıcı ve işletme cüzdanları doğrudan `UPDATE` edilmez.
- Bakiye görünümü ledger’dan üretilen transaction-safe projection olabilir (`wallets.balance_kurus`).
- Projeksiyon ledger append ile aynı transaction içinde güncellenir; sapma tespit job’u vardır.
- İşletme hakedişi çekilebilir cüzdan değildir; `business_payable` yükümlülüğüdür.
- Organizatör cüzdanı oluşturulmaz.
- Her journal entry’de toplam debit = toplam credit.
- Düzeltme yalnız reversal/compensating entry ile yapılır; silme yok.

---

## 2. Domain modül kataloğu

Her modül için: sorumluluk, entity’ler, ilişkiler, değişmezler, yetki, bölgesel kapsam, audit, background job.

### 2.1 Identity

| Alan | Tanım |
|---|---|
| Sorumluluk | Kimlik doğrulama, şifre, session, OAuth identity bağları |
| Entity | `UserAccount`, `Credential`, `Session` (token_hash), `AuthIdentity`, `EmailVerificationToken`, `PasswordResetToken` |
| İlişki | Users, Audit, SystemSettings |
| Değişmez | Tek hesap kimliği; şifre hash’siz saklanamaz; **session authoritative store = PostgreSQL**; cookie’de opaque token, DB’de yalnız hash; Redis session source of truth değil; revoke destekli |
| Yetki | Self; süper admin zorla çıkış / toplu revoke |
| Bölgesel | Yok |
| Audit | Login fail, password change, OAuth link, revoke |
| Job | Session temizliği, token expiry |

### 2.2 Users

| Alan | Tanım |
|---|---|
| Sorumluluk | Kullanıcı yaşam döngüsü, yaş, hesap durumu |
| Entity | `User`, `UserStatus` |
| İlişki | Profiles, Locations, Roles, Sanctions |
| Değişmez | ≥18; username unique; ad/soyad zorunlu |
| Yetki | Self edit sınırlı; admin yaptırım |
| Bölgesel | Kayıtlı `provinceId`/`districtId` |
| Audit | Status değişimi |
| Job | — |

### 2.3 Profiles

| Alan | Tanım |
|---|---|
| Sorumluluk | Genel profil alanları ve görünürlük tercihleri |
| Entity | `Profile`, `PrivacySettings` |
| İlişki | Users, Media, Friendships |
| Değişmez | Soyad gizlenebilir; mahalle/açık adres public değil; profil varsayılan public; arkadaş listesi görünürlüğü seçilebilir |
| Yetki | Owner; public okuma kurallara bağlı |
| Bölgesel | Şehir/ilçe görünür olabilir |
| Audit | Privacy değişiklikleri |
| Job | — |

### 2.4 Locations

| Alan | Tanım |
|---|---|
| Sorumluluk | İl/ilçe master data, slug, kullanıcı konum değişimi |
| Entity | `Province`, `District`, `UserLocation`, `LocationChangeLog` |
| İlişki | Tüm coğrafi içerikler |
| Değişmez | URL `/{provinceSlug}/{districtSlug}`; 30 günde bir değişim; değişiklik audit’li |
| Yetki | Self change rate-limited; admin override audit’li |
| Bölgesel | Türkiye tamamı |
| Audit | Her konum değişimi |
| Job | — |

### 2.5 Friendships

| Alan | Tanım |
|---|---|
| Sorumluluk | Karşılıklı arkadaşlık |
| Entity | `Friendship`, `FriendRequest` |
| İlişki | Users, Notifications, Posts visibility |
| Değişmez | Karşılıklı; konum değişince korunur; başka il arkadaşı akışta görünmez, profil erişilebilir |
| Yetki | Parties + block kontrolü |
| Bölgesel | İstek coğrafyadan bağımsız; feed kesişimi Posts’ta |
| Audit | — |
| Job | notify |

### 2.6 Follows

| Alan | Tanım |
|---|---|
| Sorumluluk | İşletme/kurum takibi |
| Entity | `Follow` |
| İlişki | Businesses, Organizations |
| Değişmez | Kullanıcı↔kullanıcı follow yok; takip tek yönlü |
| Yetki | Authenticated user |
| Bölgesel | Keşif il içi |
| Audit | — |
| Job | notify |

### 2.7 Posts

| Alan | Tanım |
|---|---|
| Sorumluluk | Gönderiler, görünürlük, coğrafi kapsam, repost |
| Entity | `Post`, `PostVisibility`, `GeoScope`, `Hashtag`, `Repost` |
| İlişki | Media, Comments, Reactions, Polls, Mentions, Groups, Events |
| Değişmez | Kronolojik; görünürlük ∩ geo; il sınırı aşılamaz; sponsorlu etiketli |
| Yetki | Author; group roles; moderation |
| Bölgesel | `province` veya `district` scope zorunlu |
| Audit | Admin silme |
| Job | mention notify, link/spam scan |

### 2.8 Media

| Alan | Tanım |
|---|---|
| Sorumluluk | Dosya metadata, işlem durumu, limitler |
| Entity | `MediaAsset`, `MediaVariant` |
| İlişki | Posts, Profiles, Businesses, Tickets QR değil |
| Değişmez | Mime allowlist; boyut limit (premium farklı); private vs public |
| Yetki | Owner; signed URL |
| Bölgesel | — |
| Audit | Sensitive doc access |
| Job | process, scan, virus |

### 2.9 Comments

| Alan | Tanım |
|---|---|
| Sorumluluk | Gönderi/yorum yorumları |
| Entity | `Comment` |
| İlişki | Posts, Mentions, Reports |
| Değişmez | Parent post görünürlüğü altında |
| Yetki | Author; mods |
| Bölgesel | Post geo’suna bağlı |
| Audit | Mod silme |
| Job | notify |

### 2.10 Reactions

| Alan | Tanım |
|---|---|
| Sorumluluk | Beğeni (ilk sürüm) |
| Entity | `Reaction` |
| İlişki | Posts, Comments |
| Değişmez | Kullanıcı başına tek tepki türü (like) |
| Yetki | Authenticated; block kontrolü |
| Bölgesel | — |
| Audit | — |
| Job | notify (batchable) |

### 2.11 Polls

| Alan | Tanım |
|---|---|
| Sorumluluk | Anket |
| Entity | `Poll`, `PollOption`, `PollVote` |
| İlişki | Posts |
| Değişmez | Bir kullanıcı bir oy (politikaya göre) |
| Yetki | Eligible viewers |
| Bölgesel | Post ile |
| Audit | — |
| Job | — |

### 2.12 Mentions

| Alan | Tanım |
|---|---|
| Sorumluluk | @kullanıcı |
| Entity | `Mention` |
| İlişki | Posts, Comments, Notifications |
| Değişmez | Geçerli username; bildirim üretir |
| Yetki | — |
| Bölgesel | Mention edilen kişi başka ilde olsa bildirim alır; içerik akış kuralı ayrı |
| Audit | — |
| Job | notify |

### 2.13 Groups

| Alan | Tanım |
|---|---|
| Sorumluluk | Gruplar, üyelik, roller, onay |
| Entity | `Group`, `GroupMember` (scoped role), `GroupApproval` |
| İlişki | Posts, Events, Users, Premium limits |
| Değişmez | Herkese açık; kullanıcı grubu admin onayı; roller owner/admin/moderator/member — global platform rolü değil |
| Yetki | Owner/admin rol atama; süper/il admin onay |
| Bölgesel | Grup geo scope |
| Audit | Onay, rol değişimi |
| Job | notify |

### 2.14 Events

| Alan | Tanım |
|---|---|
| Sorumluluk | Etkinlik oluşturma, onay, ücretli/ücretsiz |
| Entity | `Event`, `EventApproval`, `EventPricing`, `BusinessShareAgreement` |
| İlişki | Participations, Waitlists, Tickets, Auctions, Businesses |
| Değişmez | İşletme oluşturamaz; ücretli yalnız admin; belediye/üniversite/admin direkt yayın; diğerleri onaylı |
| Yetki | Role matrix |
| Bölgesel | İl veya ilçe |
| Audit | Onay, iptal, ücretli tanım |
| Job | reminder notify |

### 2.15 Participations

| Alan | Tanım |
|---|---|
| Sorumluluk | Ücretsiz/ücretli katılım kaydı |
| Entity | `Participation` |
| İlişki | Events, Waitlists, Tickets |
| Değişmez | Kontenjan dolunca waitlist; liste diğer kullanıcılara açık; ücretli self-cancel yok |
| Yetki | Self join; admin force |
| Bölgesel | Event geo |
| Audit | Admin iptal |
| Job | promote from waitlist |

### 2.16 Waitlists

| Alan | Tanım |
|---|---|
| Sorumluluk | Sıralı bekleme |
| Entity | `WaitlistEntry` |
| İlişki | Events, Participations |
| Değişmez | FIFO (aksi belirtilmedikçe); yer açılınca teklif |
| Yetki | Self; event managers view |
| Bölgesel | — |
| Audit | — |
| Job | notify seat available |

### 2.17 Tickets

| Alan | Tanım |
|---|---|
| Sorumluluk | Ücretli etkinlik bileti + QR secret |
| Entity | `Ticket`, `TicketQr` |
| İlişki | Payments, CheckIn, Events |
| Değişmez | Ödeme sonrası üretilir; benzersiz tahmin edilemez token; self-cancel yok |
| Yetki | Owner view; checker validate |
| Bölgesel | — |
| Audit | Issue, revoke |
| Job | — |

### 2.18 Check-in

| Alan | Tanım |
|---|---|
| Sorumluluk | Tek kullanımlık giriş |
| Entity | `CheckIn` |
| İlişki | Tickets, Staff |
| Değişmez | İlk başarılı check-in sonrası QR spent; tekrar reject |
| Yetki | Yetkili personel/görevli |
| Bölgesel | Event business scope |
| Audit | Her deneme (success/fail) + cihaz/oturum |
| Job | — |

### 2.19 Businesses

| Alan | Tanım |
|---|---|
| Sorumluluk | İşletme profili, doğrulama, vergi levhası |
| Entity | `Business`, `BusinessVerification`, `TaxDocument` |
| İlişki | Branches, Staff, Follows, Ads, Auctions, Wallets |
| Değişmez | Admin onay; vergi levhası zorunlu; onaylanmadan reklam/ihale yok; etkinlik oluşturamaz |
| Yetki | Owner; approver admins |
| Bölgesel | Şube konumu |
| Audit | Onay/red, belge erişimi |
| Job | — |

### 2.20 Branches

| Alan | Tanım |
|---|---|
| Sorumluluk | Her şube ayrı işletme profili |
| Entity | `Branch` (veya Business type=branch + parent) |
| İlişki | Businesses, Staff |
| Değişmez | Her şube ayrı onay; owner birden fazla şube |
| Yetki | Owner |
| Bölgesel | District/province |
| Audit | Onay |
| Job | — |

### 2.21 Organizations

| Alan | Tanım |
|---|---|
| Sorumluluk | Belediye / üniversite / kurum organizasyonları ve üyeleri |
| Entity | `Organization` (`type`: business\|municipality\|university\|institution), `OrgMembership` (owner\|admin\|staff), `OrgVerification` |
| İlişki | Events, Follows, Support, Businesses (type=business ayrı profil akışıyla) |
| Değişmez | Belediye/üniversite **kullanıcı platform rolü değildir**; org type + membership. Resmi belge veya destek başvurusu; onay sonrası etkinlik direkt; ihaleye teklif yok |
| Yetki | Org membership rollerine göre; onaylayan platform admin scope’lu |
| Bölgesel | Kurum ili |
| Audit | Doğrulama, membership değişimi |
| Job | — |

### 2.22 Staff

| Alan | Tanım |
|---|---|
| Sorumluluk | İşletme (organization type=business) personel daveti ve yetkileri |
| Entity | `OrgMembership` / `StaffPermission` (scoped: owner\|admin\|staff) |
| İlişki | Businesses, CheckIn |
| Değişmez | Global `business_owner` platform rolü yok; kaynak scoped assignment; izinler sınırlandırılabilir |
| Yetki | Business owner/admin |
| Bölgesel | Branch scope |
| Audit | Invite, revoke |
| Job | notify invite |

### 2.23 Auctions

| Alan | Tanım |
|---|---|
| Sorumluluk | Kapalı ihale yaşam döngüsü |
| Entity | `Auction`, `AuctionCriteria`, `AuctionAward` |
| İlişki | Bids, Events, Businesses, Payments |
| Değişmez | İlk sürümde oluşturma, kazanan seçme ve yeniden kazanan belirleme **yalnız `super_admin`**; manuel kazanan; 24s ödeme; `province_admin` / `district_admin` ihale oluşturamaz/kazanan seçemez |
| Yetki | Create/award/reaward: yalnız `super_admin`; bid: onaylı eligible business |
| Bölgesel | Event location (içerik kapsamı); yetki regional admin’e delege edilmez (ilk sürüm) |
| Audit | Create, award, reaward (zorunlu) |
| Job | payment deadline scheduler |

### 2.24 Bids

| Alan | Tanım |
|---|---|
| Sorumluluk | Kapalı teklifler |
| Entity | `Bid` |
| İlişki | Auctions, Businesses |
| Değişmez | Teklifler gizli; tutar/sıra/sayı rakibe kapalı; API leak engeli |
| Yetki | Bidder kendi teklifi; tüm teklifleri görme / award yalnız `super_admin` |
| Bölgesel | — |
| Audit | Admin view |
| Job | — |

### 2.25 Wallets

| Alan | Tanım |
|---|---|
| Sorumluluk | Kullanıcı ve işletme **site bakiyesi** projeksiyonu (liability) |
| Entity | `Wallet` (`owner_type` user\|business, `owner_id`, `balance_kurus`) |
| İlişki | Ledger, Payments |
| Değişmez | Doğrudan UPDATE yok; user→user transfer yok; user withdraw yok; expiry yok; yalnız TL; **organizer wallet yok**; **business_payable cüzdan değildir** |
| Yetki | Owner read; system write yalnız ledger yoluyla |
| Bölgesel | — |
| Audit | — |
| Job | reconciliation |

### 2.26 Ledger

| Alan | Tanım |
|---|---|
| Sorumluluk | Değiştirilemez çift taraflı kayıt defteri |
| Entity | `LedgerTransaction`, `LedgerEntry` |
| İlişki | Wallets, Payments, Premium, Ads, Tickets, Settlements |
| Değişmez | Append-only; her journal’da Σ debit = Σ credit; tutar kuruş; silme yok; düzeltme reversal |
| Yetki | System; admin adjustment ayrı reason + audit |
| Bölgesel | — |
| Audit | Admin adjustment zorunlu |
| Job | reconcile |

### 2.27 Payments

| Alan | Tanım |
|---|---|
| Sorumluluk | Ödeme niyetleri ve durum makinesi |
| Entity | `PaymentIntent`, `PaymentEvent` |
| İlişki | Providers, Ledger, BankTransfers |
| Değişmez | Idempotent complete; state machine |
| Yetki | Owner; webhook system |
| Bölgesel | — |
| Audit | Status transitions |
| Job | expire intents |

### 2.28 Payment Providers

| Alan | Tanım |
|---|---|
| Sorumluluk | PayTR/Shopier/Google/Apple adapter, aç/kapa, encrypted credentials |
| Entity | `ProviderConfig` (envelope-encrypted secrets; ayrı webhook_secret / api_credential alanları) |
| İlişki | Payments, SystemSettings, Audit |
| Değişmez | Plaintext yok; master key DB’de değil; enable/disable secret’ı zayıflatmaz; enable öncesi validation; admin’de yalnız maske; rotation; secret log/API/error’da yok |
| Yetki | Super admin |
| Bölgesel | — |
| Audit | Her secret/config değişikliği |
| Job | — |

### 2.29 Bank Transfers

| Alan | Tanım |
|---|---|
| Sorumluluk | EFT/havale kanıt + admin onay |
| Entity | `BankTransferClaim`, `TransferProof` |
| İlişki | Payments, Ledger, Media private |
| Değişmez | Admin onayından önce bakiye artmaz |
| Yetki | Claimant create; admin approve/reject |
| Bölgesel | — |
| Audit | Approve/reject + reason |
| Job | notify |

### 2.30 Premium

| Alan | Tanım |
|---|---|
| Sorumluluk | Abonelik, limitler, rozet |
| Entity | `PremiumPlan`, `PremiumSubscription` |
| İlişki | Wallets/Ledger, Groups, Media limits |
| Değişmez | Aylık/yıllık; fiyat/limit admin; ödeme bakiyeden; algoritmik boost yok |
| Yetki | Self purchase; admin comp audit’li |
| Bölgesel | — |
| Audit | Plan değişiklikleri |
| Job | expire/renew check |

### 2.31 Advertising

| Alan | Tanım |
|---|---|
| Sorumluluk | İşletme reklamları |
| Entity | `Advertisement`, `AdTargeting`, `AdPricing` |
| İlişki | Businesses, Wallets, Posts feed injection |
| Değişmez | Yalnız onaylı işletme; il/ilçe hedef; tarih aralığı sabit ücret; admin onay; bakiyeden tahsil; sponsorlu etiket |
| Yetki | Business owner; admin approve |
| Bölgesel | Target scope |
| Audit | Approve/reject, price change |
| Job | schedule start/stop |

### 2.32 Notifications

| Alan | Tanım |
|---|---|
| Sorumluluk | Uygulama içi bildirim |
| Entity | `Notification` |
| İlişki | Tüm domain event’ler |
| Değişmez | İlk sürüm in-app; push sonra |
| Yetki | Recipient |
| Bölgesel | — |
| Audit | — |
| Job | dispatch, SSE publish |

### 2.33 Moderation

| Alan | Tanım |
|---|---|
| Sorumluluk | Moderasyon kuyruğu orkestrasyonu |
| Entity | `ModerationCase` |
| İlişki | Reports, Sanctions, Appeals |
| Değişmez | Tek şikâyet otomatik ban değil |
| Yetki | Scope’lu adminler |
| Bölgesel | Case geo/scope |
| Audit | Her karar |
| Job | spam auto-flag |

### 2.34 Reports

| Alan | Tanım |
|---|---|
| Sorumluluk | Şikâyetler |
| Entity | `Report` |
| İlişki | Posts, Comments, Users, Groups, Events, Businesses |
| Değişmez | Kanıt opsiyonel; duplicate rate limit |
| Yetki | Reporter create; mods read |
| Bölgesel | Target scope |
| Audit | — |
| Job | — |

### 2.35 Sanctions

| Alan | Tanım |
|---|---|
| Sorumluluk | Uyarı → kısıt → geçici kapatma → kalıcı; engelleme/sessize alma |
| Entity | `Sanction`, `UserBlock`, `UserMute`, `BusinessPenalty` |
| İlişki | Users, Businesses, Appeals |
| Değişmez | Kademeli; business ihale cezası ayrı kayıt |
| Yetki | Scope admin |
| Bölgesel | Admin scope |
| Audit | Zorunlu |
| Job | expiry lift |

### 2.36 Appeals

| Alan | Tanım |
|---|---|
| Sorumluluk | İtiraz |
| Entity | `Appeal` |
| İlişki | Sanctions, Moderation |
| Değişmez | Kullanıcı/işletme itiraz hakkı |
| Yetki | Subject create; higher admin decide |
| Bölgesel | — |
| Audit | Decision |
| Job | notify |

### 2.37 Support

| Alan | Tanım |
|---|---|
| Sorumluluk | Destek ticket; kurum başvuru kanalı |
| Entity | `SupportTicket`, `SupportMessage` |
| İlişki | Organizations verification |
| Değişmez | PII minimize |
| Yetki | Author; support staff/admin |
| Bölgesel | — |
| Audit | Staff replies |
| Job | notify |

### 2.38 Audit

| Alan | Tanım |
|---|---|
| Sorumluluk | Değiştirilemez denetim kaydı |
| Entity | `AuditEvent` |
| İlişki | Tüm admin/finans kritik yollar |
| Değişmez | Append-only; actor, action, before/after, ip, requestId |
| Yetki | Super admin read |
| Bölgesel | — |
| Audit | N/A |
| Job | archive to cold storage |

### 2.39 System Settings

| Alan | Tanım |
|---|---|
| Sorumluluk | Feature flags, fiyatlar, limitler, provider switch |
| Entity | `Setting` |
| İlişki | Premium, Ads, Providers, Media |
| Değişmez | Typed settings; secret ayrı store |
| Yetki | Super admin |
| Bölgesel | — |
| Audit | Her değişiklik |
| Job | cache invalidate |

### 2.40 Localization

| Alan | Tanım |
|---|---|
| Sorumluluk | UI dili, format |
| Entity | `UserLocalePreference` |
| İlişki | Users |
| Değişmez | TR/EN/DE UI; içerik MT yok; para TL; URL: `/antalya/...`, `/en/...`, `/de/...`; `/tr` zorunlu değil; locale cookie canonical değildir |
| Yetki | Self |
| Bölgesel | — |
| Audit | — |
| Job | — |

---

## 3. Kritik tasarım konuları (1–30)

### 3.1 Tek hesap ve çoklu assignment

Aynı `user_id` altında:

- en fazla bir dizi **platform assignment** (`standard_user`, `super_admin`, `province_admin`, `district_admin` + regional scope),
- sıfır veya daha fazla **organization membership** (org type + owner/admin/staff),
- sıfır veya daha fazla **group membership** (owner/admin/moderator/member).

Aktif “acting context” (ör. şube yönetimi) istemci ipucu olabilir; yetki her zaman sunucuda yeniden hesaplanır.

### 3.2 Platform rolü ⊥ kaynak assignment

Platform enum ile org/group rolleri **aynı enum’da birleşmez**.
Yetki sırası: identity → sanction → platform permission → regional scope → org/group assignment → ownership → geo visibility.
`province_admin` scope=`province:X`; `district_admin` scope=`district:Y`; `super_admin` platform.

### 3.3 İl/ilçe veri izolasyonu

- Her geo içerikte `province_id`, `geo_scope` (`province`|`district`), district scope ise `district_id` FK.
- Index: sık kullanılan `(province_id, geo_scope, district_id, created_at DESC)` vb.
- Repository katmanı zorunlu `ViewerScope`; controller ham geo sorgu yazmaz.
- Başka il: tutarlı 404/403; Aşama 05’ten itibaren negatif integration test zorunlu.
- Admin bypass yalnız auditli ayrı policy; süper admin dışı kapsam dışı sorgu üretemez.
- RLS kararı en geç Aşama 05 öncesi spike ile kilitlenir (ADR-024).

### 3.4 Paylaşım görünürlüğü

Sıra sabit: **önce geo**, sonra audience visibility (`public|friends|group|same_city`), sonra block.
`same_city` = aynı il. Eski il arkadaşı için doğrudan **profil** DTO istisnası feed’i açmaz.

### 3.5 30 günlük konum kuralı

`location_changed_at + 30d <= now` değilse reject. Arkadaşlıklar dokunulmaz. Feed yeni ile bağlanır. Audit + abuse counter.

### 3.6 Arkadaşlık yaşam döngüsü

request → accept/reject/cancel → friends → unfriend. Block, mevcut isteği iptal eder ve etkileşimi keser. Konum değişimi state’i bozmaz.

### 3.7 İşletme takip

`follows(follower_user, target_business|org)`. Unfollow serbest. İşletme kullanıcıyı “arkadaş” edinemez.

### 3.8 Grup onay ve roller

create → `pending_approval` → approve/reject. Grup rolleri scoped: owner, admin, moderator, member (global platform rolü değil). Owner/admin atar. Premium grup kotası enforce.

### 3.9 Etkinlik onay

| Oluşturan | Yayın |
|---|---|
| standard_user / group admin|moderator (policy) | pending → platform admin approve |
| municipality/university org membership + yetki | published |
| super_admin (ücretli dahil) | published |
| business org | forbidden |

### 3.10 Bekleme listesi

capacity full → waitlist queue. Ayrılma/iptal (ücretsiz) → sıradaki adaya hak. Timeout ile otomatik geçiş politikası Aşama 10’da sabitlenir (öneri: 12s yanıt).

### 3.11 Ücretli etkinlik

Yalnız admin + işletme anlaşması (`share_type=percent|fixed`). Bilet bedeli ledger ile kullanıcı cüzdanından platform gelir + işletme hakediş hesabına ayrılır.

### 3.12 QR bilet güvenliği

- `ticket_public_id` + yüksek entropili `qr_secret` (≥128 bit)
- QR payload imzalı veya tek kullanımlık token
- Secret yanıtta yalnızca sahip ekranında; listelerde yok
- Rate limit validate endpoint

### 3.13 Tek kullanımlık bilet doğrulama ve doğal attendance

Kişisel bilet QR: `UPDATE event_tickets SET used_at=now() WHERE id=? AND used_at IS NULL RETURNING *` — 0 row ⇒ reject. Attendance kaydı aynı transaction içinde yükseltilir; duplicate satır üretilmez.

Doğal attendance (`Buradayım` / self-present) bilet gerektirmez. Pencere sunucu saatine bağlıdır. State downgrade yoktur: `NONE → SELF_PRESENT → VERIFIED` veya `NONE → VERIFIED`. Organizer yalnız kendi/yönettiği etkinlikte doğrulayabilir; işlem `admin_audit_events` ile kaydedilir. Verification source kamuya açılmaz.

### 3.14–3.15 Kapalı teklif ve gizlilik

Bidder endpoints yalnız own bid döner. Admin endpoints ayrı permission. Aggregate count/min/max bidder’a kapalı. Log’larda tutar maskelenebilir.

### 3.16 Kazanan seçimi

Manuel; en yüksek otomatik değil. İlk sürümde kazanan seçme ve yeniden seçme yalnız `super_admin`. Seçim gerekçesi opsiyonel not + zorunlu audit. İleride süper admin tarafından açıkça etkinleştirilen, auditli bölgesel delegasyon eklenebilir; başlangıç yetkisi değildir.

### 3.17 24 saat ödeme

Award → `payment_due_at=now+24h`. Scheduler job: due geçtiyse award void + penalty + reopen selection.

### 3.18 İşletme ceza kaydı

`business_penalties` (non_payment, false_claim, …). Tekrarlayan ceza yaptırım kademesine girdi olur; tek ceza otomatik kalıcı ban değil.

### 3.19 İşletme hakedişi

Hakediş = `business_payable` yükümlülüğü (çekilebilir işletme cüzdanı değil).
`settlements`: pending → admin EFT yaptıktan sonra `paid` + ledger (payable debit, bank credit). Organizatör cüzdanı yok.

### 3.20 Site bakiyesi

- `wallet_user`: bilet, premium (liability).
- `wallet_business`: reklam, ihale ödeme yükümlülüğü için site bakiyesi (liability); hakediş buraya karışmaz.
- Transfer/withdraw yok. İade aynı user wallet’a. Doğrudan UPDATE yok.

### 3.21 Değiştirilemez ledger — dengeli örnekler

Platform açısından kullanıcı/işletme cüzdanı **yükümlülüktür** (liability). Liability azalması debit, artması credit’tir. Tutarlar kuruş.

#### 1) PayTR/Shopier ile kullanıcı bakiyesi yükleme — 100,00 TL

| account | debit | credit |
|---|---:|---:|
| `platform_clearing` (asset) | 10000 | |
| `wallet_user:{id}` (liability) | | 10000 |
| **Toplam** | **10000** | **10000** |

#### 2) EFT ile kullanıcı bakiyesi yükleme (admin onay sonrası) — 100,00 TL

| account | debit | credit |
|---|---:|---:|
| `bank_cash` (asset) | 10000 | |
| `wallet_user:{id}` (liability) | | 10000 |
| **Toplam** | **10000** | **10000** |

#### 3) Ücretli etkinlik bileti — 500,00 TL; işletme payı 150,00 TL

| account | debit | credit |
|---|---:|---:|
| `wallet_user:{id}` (liability) | 50000 | |
| `platform_event_revenue` | | 35000 |
| `business_payable:{businessId}` | | 15000 |
| **Toplam** | **50000** | **50000** |

#### 4) Zorunlu etkinlik iptali → cüzdana iade (3’ün tersi)

| account | debit | credit |
|---|---:|---:|
| `platform_event_revenue` | 35000 | |
| `business_payable:{businessId}` | 15000 | |
| `wallet_user:{id}` (liability) | | 50000 |
| **Toplam** | **50000** | **50000** |

#### 5) Premium satın alma — 200,00 TL

| account | debit | credit |
|---|---:|---:|
| `wallet_user:{id}` | 20000 | |
| `premium_revenue` | | 20000 |
| **Toplam** | **20000** | **20000** |

#### 6) İşletme reklam ödemesi — 300,00 TL

| account | debit | credit |
|---|---:|---:|
| `wallet_business:{id}` | 30000 | |
| `ads_revenue` | | 30000 |
| **Toplam** | **30000** | **30000** |

#### 7) İşletmenin ihale teklif bedelini ödemesi — 1.000,00 TL

| account | debit | credit |
|---|---:|---:|
| `wallet_business:{id}` | 100000 | |
| `auction_revenue` | | 100000 |
| **Toplam** | **100000** | **100000** |

#### 8) İşletme hakedişinin EFT ile ödenmesi — 150,00 TL

| account | debit | credit |
|---|---:|---:|
| `business_payable:{id}` | 15000 | |
| `bank_cash` | | 15000 |
| **Toplam** | **15000** | **15000** |

Settlement kaydı `paid` olur. Bu işlem `wallet_business` bakiyesini artırmaz.

#### 9) Hatalı işlemin ters kayıtla düzeltilmesi (ör. yanlış premium tahsilatı)

| account | debit | credit |
|---|---:|---:|
| `premium_revenue` | 20000 | |
| `wallet_user:{id}` | | 20000 |
| **Toplam** | **20000** | **20000** |

Orijinal kayıt silinmez; yeni compensating journal açılır (audit + reason zorunlu).

### 3.22 Idempotency

Uygulama istekleri:

- Unique: `(actor_id, operation, idempotency_key)`
- `request_hash` saklanır; aynı key farklı payload → **conflict**
- Global tekil `idempotency_key` **kullanılmaz**

Webhook:

- Unique: `(provider, provider_event_id)`

### 3.23 PayTR / Shopier adapter

```text
PaymentProviderAdapter {
  createSession(intent)
  parseWebhook(headers, rawBody)
  verifySignature(...)
  mapStatus(...)
  validateConfigBeforeEnable(...)
}
```

`paytr.enabled` / `shopier.enabled` admin’den; secret’lar envelope-encrypted; webhook_secret ve api_credential ayrı alanlar.

### 3.24 Webhook güvenlik sırası

1. raw body alınır
2. provider belirlenir
3. signature doğrulanır
4. amount / currency / reference eşleşmesi
5. event durable kaydedilir `(provider, provider_event_id)`
6. aynı transaction veya güvenli job ile işlenir
7. yalnız başarılı ve geçerli event için finansal mutation

| Durum | Yanıt | Finans |
|---|---|---|
| Geçersiz signature | 4xx + security log | Trusted event değil; mutation yok |
| Geçerli, ilk işleme | 2xx | Ledger bir kez |
| Geçerli, duplicate | 2xx | İkinci ledger yok |

### 3.25 EFT süreci

user upload proof → pending → admin verify amount/ref → ledger (örnek 2) veya reject. Private media. Onay öncesi bakiye artmaz.

### 3.26 Premium yaşam döngüsü

purchase → active until → expired. Limitler subscription status’a bağlı. Plan price değişimi yeni satın almalara.

### 3.27 Reklam bütçesi

create → price quote → hold/charge on approve → scheduled → serving → ended. Yetersiz bakiye approve engeli. Target province/district.

### 3.28 Şikâyet / yaptırım / itiraz

report → case → decision (warn/restrict/temp/perm) → notify → appeal → uphold/overturn. Evidence retained per retention policy.

### 3.29 Vergi levhası / kurum belgesi

Private bucket; access audited; only assigned admins; download signed URL TTL kısa; malware scan.

### 3.30 Kişisel veri ve gizli belge

Minimization; mahalle/açık adres public API’den çıkar; KVKK silme/anonimleştirme alanları şemada rezerv; backup encryption.

---

## 4. Tehdit modeli

| Tehdit | Koruma |
|---|---|
| Hesap ele geçirme | Argon2id, rate limit, session revoke, ileride 2FA hazırlığı, breach detection |
| Rol yükseltme | Sunucu RBAC; client role ignore; privilege tests |
| Bölgesel veri sızıntısı | ViewerScope zorunlu repository + merkezi policy + negatif integration test + RLS spike kararı |
| Sahte işletme belgesi | Human review, audit, penalty, document authenticity checklist |
| Zararlı dosya | Mime sniff, extension allowlist, antivirus hook, no executable serve |
| Spam | Rate limits, link heuristics, report queue, temporary restrict |
| Bot hesaplar | Captcha eşiği, device fingerprint soft, email verify (Aşama 21) |
| Sahte ödeme webhook | Signature verify, secret rotation, idempotency, amount match |
| Çift harcama | DB transaction + row lock wallet + ledger balance check |
| QR replay | Single-use transition, audit, short-lived signed tokens opsiyonel |
| İhale teklif sızıntısı | Separate serializers, no leak fields, admin-only aggregates |
| Admin kötüye kullanım | Mandatory audit, dual control ileride kritik işlemlerde, scope limits |
| Kişisel veri sızıntısı | Field-level public DTOs, private docs, log redaction, least privilege |

---

## 5. Yetki matrisi (özet)

Platform rolleri ile kaynak assignment'lar ayrı sütunlarda:

| Aksiyon | standard_user | province/district_admin | super_admin | business membership | municipality/university membership |
|---|---|---|---|---|---|
| Post oluştur | yes | yes (kişisel) | yes | org profil kuralları | yes |
| Grup oluştur | yes (onay) | yes | yes | — | yes |
| Etkinlik oluştur | yes (onay) | onay/yönetim | yes ücretli dahil | no | yes direkt |
| İhale aç | no | no | yes (yalnız) | no | no |
| Kazanan seç / yeniden seç | no | no | yes (yalnız) | no | no |
| Teklif ver | no | no | no | yes onaylı business | no |
| Reklam | no | onay kuyruğu | onaylar | yes onaylı business | no |
| Yaptırım | no | kendi regional scope | yes | no | no |

İlk sürüm: ihale oluşturma, kazanan seçme ve yeniden kazanan belirleme yalnız `super_admin`. `province_admin` / `district_admin` bu işlemleri yapamaz. İleride süper admin tarafından açıkça etkinleştirilen, auditli bölgesel delegasyon eklenebilir; başlangıç yetkisi değildir.

Grup yönetimi yalnız ilgili group membership (owner/admin/moderator) ile yapılır; platform rolü değildir.

---

## 6. Veri izolasyonu sözde kodu

```text
assertCanViewFeedItem(viewer, resource):
  # 1) Geo önce
  if viewer.province_id != resource.province_id:
    deny

  if resource.geo_scope == province:
    # aynı ilin bütün ilçelerinde görünür
    pass
  else if resource.geo_scope == district:
    if viewer.active_district_id != resource.district_id:
      deny

  # 2) Audience visibility geo'dan sonra
  if resource.visibility == friends and not friends(viewer, author): deny
  if resource.visibility == group and not member(viewer, resource.group_id): deny
  if resource.visibility == same_city and viewer.province_id != resource.province_id: deny
  if blockedEither(viewer, author): deny
  allow

assertCanViewProfile(viewer, profileOwner):
  # Eski il arkadaşı: doğrudan profil DTO erişimine izin verilebilir.
  # Bu istisna feed/list geo kuralını gevşetmez; eski il içeriğini akışa açmaz.
  ...
```

Repository kuralı: `listFeed(viewerScope, ...)` — `ViewerScope` yoksa derleme/çalışma zamanı hatası; controller SQL yazmaz.

---

## 7. Ledger hesap planı (başlangıç)

| Hesap kodu | Tür | Anlam |
|---|---|---|
| `wallet_user:{id}` | liability | Kullanıcı site bakiyesi |
| `wallet_business:{id}` | liability | İşletme site bakiyesi (reklam/ihale) |
| `business_payable:{id}` | liability | Ödenecek hakediş (cüzdan değil) |
| `platform_clearing` | asset | PayTR/Shopier clearing |
| `bank_cash` | asset | Banka / EFT |
| `platform_event_revenue` | revenue | Ücretli etkinlik platform payı |
| `premium_revenue` | revenue | Premium |
| `ads_revenue` | revenue | Reklam |
| `auction_revenue` | revenue | İhale |
| `eft_suspense` | asset/clearing | EFT incelemede (opsiyonel) |

**Yok:** organizer wallet.
Tüm hareketler `LedgerTransaction` + dengeli `LedgerEntry` satırları.

---

## 8. Uyumluluk notları

- KVKK: aydınlatma metinleri, saklama süreleri, silme talebi veri modeli Aşama 17–21.
- Mali kayıtlar yasal saklama için silinmez; kullanıcı silmede finansal anonimleştirme.
- Ödeme sağlayıcı PCI: kart verisi bizde tutulmaz; redirect/iFrame modeli.
