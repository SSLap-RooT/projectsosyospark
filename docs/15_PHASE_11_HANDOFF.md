# SOSYOSPARK Phase 11 Handoff

Tarih: 2026-08-02

## Kapsam

Phase 11 teknik kabulü; işletme/kurum, şube/profil, personel, davet, takip ve özel belge akışlarının backend enforcement, sözleşme, veritabanı ve web route entegrasyonlarını doğrulamak için yapıldı.

Bu kabul sırasında yeni uçtan uca API entegrasyon testi eklendi:

- `apps/api/src/organizations/organizations.integration.test.ts`

Test dosyası 94 kabul maddesini 5 senaryo bloğunda kapsar:

- Başvuru durum geçişleri, zorunlu belge, body claim doğrulama ve history.
- Platform admin scope, moderasyon ve scope/body bypass reddi.
- Şube/profil modeli, public privacy, özel belge ACL ve object storage güvenliği.
- Davet, üyelik, rol sınırları ve token güvenliği.
- Takip idempotency, pagination, no-store ve ViewerScope izolasyonu.

## Kabulde Bulunan ve Düzeltilen Hatalar

- Personel rolünün özel belge içeriğini okuyabilmesi kapatıldı; içerik okuma yalnız owner/admin ve yetkili platform admin ile sınırlandı.
- Admin karar akışlarında geçersiz durum geçişleri engellendi; approve/reject/request-changes yalnız `pending_approval`, suspend/close yalnız `active` durumundan yapılır.
- Admin `close` aksiyonu controller ve service katmanında tamamlandı.
- Geçersiz belge dosyası ve bozuk JSON body hataları kontrollü 400/413 cevabına indirildi.
- Çok profilli kurumlarda org-level belge/davet oluşturmanın profile join yüzünden çoğalması engellendi.
- Admin tarafından oluşturulan davetlerin owner/admin davet listesinde güncel token ile görünmesi sağlandı.
- Davet kabulünde mevcut membership conflict durumunun invitation'ı accepted olarak işaretlemesi engellendi.
- Owner rol değişimi gibi değiştirilemeyen membership güncellemelerinde sessiz başarı yerine 404 döndürülmesi sağlandı.

## Doğrulama Sonuçları

Başarılı:

- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/organizations/organizations.integration.test.ts`
  - 2 ayrı çalıştırma: 1 test file, 5 test, tamamı geçti.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/groups/groups.integration.test.ts src/posts/posts.integration.test.ts src/social/social.integration.test.ts`
  - 3 test file, 53 test, tamamı geçti.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/events/events.integration.test.ts --testNamePattern "cursor pagination"`
  - 1 test geçti, 10 test skipped.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/events/events.integration.test.ts --testNamePattern "FIFO waitlist"`
  - 1 test geçti, 10 test skipped.
- `pnpm --filter @sosyospark/api exec vitest run src/organizations/document-safety.test.ts`
  - 1 test file, 2 test geçti.
- `pnpm --filter @sosyospark/contracts test:unit`
  - 3 test file, 11 test geçti.
- `pnpm --filter @sosyospark/database test:unit`
  - 1 test file, 2 test geçti.
- `pnpm lint`
  - 12 task başarılı.
- `pnpm format:check`
  - Prettier kontrolü geçti.
- `pnpm typecheck`
  - 12 task başarılı.
- `pnpm test:unit`
  - 12 task başarılı; web/api/config/contracts/database/ui unit testleri geçti.
- `pnpm build`
  - 8 task başarılı.
- `pnpm db:status`
  - Phase 11 tabloları mevcut; applied migrations listesi 8'e kadar doğrulandı.
- `git diff --check`
  - Whitespace hatası yok.

Notlar:

- `pnpm db:status` sandbox içinde `tsx` IPC `/tmp` pipe izni nedeniyle `EPERM` verdi; aynı komut dış izinle başarılı çalıştı.
- İlk geniş events/groups/posts/social regression çalıştırmasında `events.integration.test.ts` içinde `ECONNRESET` görüldü.
- `events.integration.test.ts` tek başına çalıştırıldığında iki failure görüldü: bir `ECONNRESET`, bir pagination assertion. Aynı iki kritik events senaryosu izole `--testNamePattern` ile tekrarlandığında geçti. Bu durum Phase 11 değişiklikleriyle doğrudan ilişkilendirilmedi ve events kodunda değişiklik yapılmadı.
- İlk `pnpm test:unit` çalıştırmasında `apps/web/src/features/auth/register-form.test.tsx` Türkçe locale testi 5 saniye timeout verdi; test izole tekrarlandığında geçti ve ardından tam `pnpm test:unit` başarılı tamamlandı.

## Çalıştırılmayanlar

Kullanıcı talimatı gereği aşağıdakiler çalıştırılmadı:

- `pnpm check`
- Browser smoke test
- Screenshot doğrulaması
- Detaylı görsel QA

## Git Durumu

Commit veya push yapılmadı.

Çalışma ağacında Phase 11 kapsamındaki kaynak değişiklikleri ve yeni dosyalar duruyor. Ayrıca handoff belgesi bu teknik kabul sırasında eklendi.

## Teknik Kabul Kararı

Phase 11 backend/domain teknik kabulü, organization odaklı entegrasyon testleri ve repo kalite komutları açısından geçti.

Kalan risk: events entegrasyon suite'inde Phase 11 dışı görünen non-deterministic failure izleri var; izole kritik events senaryoları geçti, fakat events suite stabilitesi ayrı bir bakım konusu olarak ele alınmalı.
