# Sosyal Pasaport V1 — geliştirme ve doğrulama

Sosyal Pasaport resmi belge değildir. Varsayılan görünürlük `private` olur.
Bu çalışma production dağıtımı veya migration uygulama onayı değildir.

## Kanıt ve gizlilik

- `first_event`, `events_5`, `events_10`: distinct etkinlik, `checked_in` katılım,
  `verified` check-in, dolu `verified_at` ve `event_qr`, `event_code`, `organizer`
  veya `ticket_scan` doğrulaması gerekir. Kayıt/ilgi/self-present yeterli değildir.
- `first_group`: onay tarihi bulunan gruptaki üyelik kaydı. Ayrılma/çıkarılma üyelik
  satırını silmez; mevcut repository status ve `ended_at` günceller. Grup fiziksel
  silinirse üyelik FK cascade ile silinebilir; kazanılmış damga korunur.
- `first_hosted_event`: tamamlanma tarihi bulunan, tamamlanmış bireysel organizasyon.
- Kaynak türü/kimliği yalnız veritabanında tutulur. API konum, etkinlik/grup geçmişi
  veya kaynak kimliği döndürmez. Başkalarına yalnız kazanılmış damgalar gösterilir.
- Oturum zorunlu; public giriş yapmış herkese, friends gerçek arkadaşlara,
  private owner/super_admin'a açık. Engel, owner haricinde admin dahil erişimi keser.
- GET salt okunurdur ve `Cache-Control: no-store` kullanır. Görünürlük PATCH'i
  session, origin ve strict Zod doğrulamasıyla korunur.

## Kazanım ve bildirim

Transaction ve kullanıcı/tanım unique kısıtı tekrarları önler. Hook'lar başarılı
check-in, kod doğrulama, organizatör doğrulaması, grup katılımı/onayı ve etkinlik
tamamlanmasının ardından çalışır. Kaynak timestamp'leri SQL'e ISO string gönderilir.

Yalnız yeni kazanım mevcut notification/unread/SSE altyapısına bildirilir;
bildirim bağlantısı `/pasaport` olur. Bildirim hatası damgayı geri almaz.
**Sınır:** bildirim için durable outbox/retry yoktur; commit sonrasında process
kesilirse bildirim kaçabilir. Backfill bu bildirimleri yeniden göndermez.

## Backfill güvenliği

Runner: `/opt/sosyospark/app/apps/api/src/passport/run-passport-backfill.ts`.
Paket komutu: `pnpm --filter @sosyospark/api passport:backfill --dry-run --batch-size=100`.
Bu komut için önceden açık `PASSPORT_DATABASE_URL` gerekir; ortam dosyası yüklenmez.
Yazma için hem `--write` hem `PASSPORT_BACKFILL_WRITE=YES` gerekir.
Batch 1–500, UUID keyset pagination; bildirim kapalıdır. Varsayılan dry-run olup
runner bağlantısında read-only transaction varsayılanı da etkinleştirilir.
Production'a karşı çalıştırılmadı. URL/secret loglanmamalıdır.

## Testler

- API birim testleri: `pnpm --filter @sosyospark/api test:unit --maxWorkers=2`.
- Pasaport: API dizininde `pnpm exec vitest run --config vitest.passport.config.ts`.
- Gerçek SQL suite yalnız `PASSPORT_DISPOSABLE_TEST=YES` ile çalışır; sabit
  `/tmp/sosyospark-passport-validation/socket`, port 55486, `passport_test` DB ve
  `sosyospark` kullanıcı kullanır. TCP adresi veya farklı DB tespit edilirse durur.
- Boş disposable DB'de journal sırasıyla tüm migration SQL'lerini uygular.
  Mevcut test DB'sinde migration tekrarlanmaz; yeni fixture'lar UUID ile ayrılır.
  Production migrator/journal tablosunun davranışını ayrıca doğrulamaz.
- Web: web dizininde `pnpm exec vitest run src/features/passport/passport-page.test.tsx src/features/feed/notifications-page.test.tsx`.
- Kaynak typecheck, mevcut `dist` çıktılarını değiştirmemek için geçici source alias
  config'leriyle çalıştırıldı; build/deploy yapılmadı.

## Kabul için kalanlar

12 Eylül 2026 itibarıyla tamamlanan doğrulamalar: Passport API hedefli testleri,
API/web kaynak typecheck ve `git diff --check` başarılı. İzole PostgreSQL 16.9
üzerinde Passport integration suite 18 PASS / 0 FAIL; 0056 dahil migration SQL
zinciri başarılı. Web hedefli DOM testleri 9 PASS / 0 FAIL (8 Passport arayüzü,
1 Passport bildirim bağlantısı). Bunlar önceki doğrulama sonuçlarıdır;
checkpoint işlemi için testler yeniden çalıştırılmadı.

Ayrı disposable ortamda doğrulanmış production backup restore edildi;
baseline 0055 applied / 0056 pending olarak doğrulandı. Mevcut resmi migration
runner ile yalnız 0056 upgrade başarılı; kritik mevcut veri sayıları korundu.
Current eski API artifact'ının ayrı test instance'ı 0056 şemasıyla boot etti;
health, auth/session, profile, events ve groups okumaları başarılı oldu.
Bu minimum compatibility smoke doğrulamasıdır; tam platform E2E veya kapsamlı
HTTP origin güvenlik testi değildir. Production'a migration, DB write, build,
deploy veya servis restart yapılmadı; production deploy henüz yapılmadı.

Gerçek tarayıcı desktop/mobile görsel kabulü yapılmadı:
`VISUAL_ACCEPTANCE = USER_REVIEW_REQUIRED`. DOM testleri görsel kabul yerine
geçmez. Production öncesi ayrı onaylı süreçte migration rollout, paket build
sırası (contracts/database ardından API/web), deployment smoke ve görsel kabul
gereklidir. Teknik checkpoint, production dağıtımı veya görsel kabul onayı değildir.
