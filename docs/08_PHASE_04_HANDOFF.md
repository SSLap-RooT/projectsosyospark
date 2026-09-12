# SosyoSpark — Aşama 04 Handoff

**Belge:** `08_PHASE_04_HANDOFF.md`  
**Aşama:** 04 — Çalışan kayıt, giriş, session ve temel profil  
**Durum:** REVIEW_REQUIRED

---

## 1. Oluşturulan tablolar

| Tablo             | Amaç                                                     |
| ----------------- | -------------------------------------------------------- |
| `users`           | Hesap kimliği, e-posta, status, last_login               |
| `auth_accounts`   | Provider bağları (email_password / google / apple hazır) |
| `sessions`        | PostgreSQL authoritative session (token hash)            |
| `user_profiles`   | Username, ad/soyad, birth_date, bio, gizlilik            |
| `security_events` | Kayıt/giriş/çıkış/şifre güvenlik izleri                  |
| `terms_consents`  | Terms + privacy sürümlü onay kayıtları                   |

## 2. Migration

- **Ad:** `0000_nice_ultimo` (`packages/database/drizzle/0000_nice_ultimo.sql`)
- Drizzle kit ile üretildi; forward-only
- Uygulama: `pnpm db:migrate` (container start’ta otomatik yok)
- Durum: `pnpm db:status`
- Tekrar migrate güvenli (no-op)

## 3. Auth mimarisi

- NestJS `AuthModule` (`apps/api/src/auth`)
- Same-origin `/api/v1/auth/*` ve `/api/v1/profile/*`
- Transaction içinde register (user + auth_account + profile + consents + security_event)
- Session cookie ile oturum; API ve server-side route’lar session’ı yeniden doğrular
- Middleware yalnız locale; güvenlik sınırı değildir

## 4. Session cookie kuralları

| Ortam              | Cookie adı                  | Secure  |
| ------------------ | --------------------------- | ------- |
| Development (HTTP) | `sosyospark_session`        | `false` |
| Staging/production | `__Host-sosyospark_session` | `true`  |

Ortak: HttpOnly, SameSite=Lax, Path=/, Domain yok (host-only).  
DB’de yalnız HMAC-SHA256 token hash (`SESSION_SECRET`). Absolute + idle TTL config üzerinden. `last_seen` throttle’lı.

## 5. Password hashing

- Argon2id (`@node-rs/argon2`)
- Parametreler: `PASSWORD_ARGON2_MEMORY_KIB`, `TIME_COST`, `PARALLELISM`
- Min 10 / max 128; en az bir harf + bir rakam
- Plaintext parola loglanmaz

## 6. Rate limiting

Redis sayaçları:

- Register: IP
- Login: IP + normalized email
- Change password: user id

Aşımda `RATE_LIMITED` (enumerasyon sızdırmaz).

## 7. CSRF / origin

State-changing isteklerde `Origin` (veya `Referer`) `APP_ORIGIN` / `CORS_ORIGIN` ile eşleşmeli. Wildcard CORS yok. SameSite=Lax tek başına yeterli sayılmaz.

## 8. API endpointleri

| Method | Path                           |
| ------ | ------------------------------ |
| POST   | `/api/v1/auth/register`        |
| POST   | `/api/v1/auth/login`           |
| POST   | `/api/v1/auth/logout`          |
| GET    | `/api/v1/auth/session`         |
| POST   | `/api/v1/auth/change-password` |
| GET    | `/api/v1/profile/me`           |
| PATCH  | `/api/v1/profile/me`           |

Sözleşmeler: `@sosyospark/contracts` (Zod). Hata kodları makine-okunur; uzun lokalize metin API’den dönmez.

## 9. Web route’ları

| TR                  | EN                        | DE                             |
| ------------------- | ------------------------- | ------------------------------ |
| `/giris`            | `/en/login`               | `/de/anmelden`                 |
| `/kayit`            | `/en/register`            | `/de/registrieren`             |
| `/profil`           | `/en/profile`             | `/de/profil`                   |
| `/profil/duzenle`   | `/en/profile/edit`        | `/de/profil/bearbeiten`        |
| `/ayarlar/guvenlik` | `/en/settings/security`   | `/de/einstellungen/sicherheit` |
| `/onboarding/konum` | `/en/onboarding/location` | `/de/onboarding/standort`      |

Merkezi helper: `apps/web/src/features/auth/routes.ts`.

## 10. Profil kapsamı

Gösterilir: avatar placeholder/baş harf, ad/soyad (gizleme ayarı), username, bio, e-posta (kendi profil), üyelik tarihi.  
Düzenlenebilir: firstName, lastName, username, hideLastName, bio.  
Bu aşamada yok: avatar upload, doğum tarihi değişimi, konum, arkadaş/gönderi/premium.

## 11. TR / EN / DE

Form, validation, navigasyon, profil, güvenlik, onboarding ve a11y metinleri üç dilde `messages.ts` içinde.

## 12. Test sonuçları

| Paket                                                           | Sonuç           |
| --------------------------------------------------------------- | --------------- |
| Unit (auth lib, contracts, web auth/routes/forms, mevcut shell) | Geçti           |
| Integration (auth 13 + health 3)                                | Geçti           |
| Auth browser smoke (`pnpm smoke:auth`)                          | `AUTH_SMOKE_OK` |

## 13. Manuel kabul

Temiz browser context ile doğrulandı (smoke + API curl):

1. `/kayit` açılır
2. 18+ benzersiz kullanıcı kaydolur
3. Session cookie oluşur
4. Onboarding konum ekranına yönlenir  
   5–8. Profil görüntüleme/düzenleme ve kalıcılık  
   9–10. Çıkış + korumalı redirect  
   11–12. Tekrar giriş + session korunur  
   13–15. Şifre değişimi; eski şifre fail, yeni şifre ok

Test kimlik bilgileri bu belgeye yazılmaz.

## 14. Henüz yok / kapalı

- E-posta doğrulama zorunlu değil (ve gönderilmez)
- Google / Apple OAuth kapalı (yalnız veri modeli + pasif “yakında” metni)
- Konum seçimi Aşama 05’e bırakıldı (onboarding bekleme ekranı)
- Şifremi unuttum yok

## 15. PWA / cache

- SW `/api/` cache etmez; auth HTML denylist + `CLEAR_USER_CACHE` message hook
- Auth/session/profile cevapları `Cache-Control: no-store`
- Protected Next route’lar `force-dynamic`

## 16. Bilinen sınırlamalar

- `hasLocation` her zaman `false` → authenticated kullanıcı onboarding konum’a gider
- Development’ta `__Host-` yerine `sosyospark_session` (Secure kapalı HTTP)
- OAuth provider adapter implementasyonu yok
- Avatar/media yok

## 17. Aşama 05’e geçiş şartları

1. Bu handoff REVIEW onayı
2. Auth akışının tarayıcıda yeşil kalması
3. `pnpm check` + integration + smoke yeşil
4. RLS spike / ADR-024 kararı (yol haritası önkoşulu) kilitlenmiş olmalı

**Aşama 05 kesin kapsamı:** il/ilçe seed, kayıt/onboarding konum seçimi, bölgesel URL gezinme, ViewerScope zorunlu repository, 30 gün kuralı, cross-province negatif testler.
