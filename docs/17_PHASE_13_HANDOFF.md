# SosyoSpark — Phase 13 Handoff

**Aşama:** 13 — Finansal omurga, cüzdan, EFT ve ödeme provider altyapısı  
**Durum:** TECHNICAL_ACCEPTANCE_REVIEW_PASSED

## Kapsam

- TRY/kuruş bazlı generic ledger hesap modeli eklendi.
- Immutable ledger transaction + ledger entry tabloları ve wallet projection tablosu eklendi.
- Kullanıcı cüzdanı, işletme cüzdanı, EFT bildirim/onay, provider config, payment intent ve webhook event tabloları eklendi.
- Merkezi `FinancialLedgerService` double-entry invariantı, idempotency request hash kontrolü, reversal ve wallet projection update desteğiyle eklendi.
- User wallet ve active organization profile wallet API uçları eklendi.
- Admin finance EFT approve/reject, provider enable/disable/config update ve ledger transaction detail uçları eklendi.
- PayTR adapter callback hash doğrulaması resmi `dev.paytr.com` iFrame callback dokümanına göre uygulandı.
- Shopier adapter güvenli şekilde kapalı bırakıldı; resmi açık imza/webhook detayı doğrulanmadan para hareketi üretmiyor.
- Phase 12 manuel auction EFT confirm akışı ledger transaction üretecek şekilde bağlandı.
- Service worker finance/wallet/payment route denylist’i genişletildi.
- TR/EN/DE temel wallet, EFT, provider ve admin finance route iskeletleri eklendi.

## Migration

- **Ad:** `0009_phase_13_finance`
- **Dosya:** `packages/database/drizzle/0009_phase_13_finance.sql`
- Eklenen ana tablolar:
  - `ledger_accounts`
  - `ledger_transactions`
  - `ledger_entries`
  - `wallet_balance_snapshots`
  - `bank_transfer_requests`
  - `payment_provider_configs`
  - `payment_intents`
  - `payment_webhook_events`
  - `finance_admin_audit_events`
- `auction_payment_obligations.ledger_transaction_id` forward-only column olarak eklendi.

Not: Repo migration journal’ında Phase 12 dosyası listelenmemişti fakat geliştirme DB’sinde Phase 12 uygulanmıştı. Journal, mevcut DB gerçeğiyle uyumlu olacak şekilde yeni Phase 13 entry’si sıradaki migration olarak kaydedildi.

## Ledger Model

- Hesap sahipliği:
  - `platform`
  - `user`
  - `organization_profile`
- İlk sürüm currency yalnız `TRY`.
- Platform account türleri:
  - `platform_cash_eft`
  - `platform_cash_paytr`
  - `platform_cash_shopier`
  - `payment_provider_clearing`
  - `platform_revenue`
- Liability account türleri:
  - `user_wallet_liability`
  - `business_wallet_liability`
  - `business_payable_liability`

## Double-Entry ve Reversal

- `FinancialLedgerService.post` en az iki entry, pozitif integer kuruş ve debit/credit eşitliği kontrol ediyor.
- Aynı idempotency key aynı request hash ile tekrarlandığında mevcut transaction döner.
- Aynı key farklı payload ile kullanılırsa işlem reddedilir.
- `reverse` eski entry’leri değiştirmez, ters yönlü yeni transaction üretir ve kaynak transaction’ı `reversed` yapar.
- Wallet projection yalnız user/business wallet liability hesapları için transaction içinde güncellenir.
- Wallet debit projection update atomik `balance + delta >= 0` koşuluyla yapılır; yetersiz bakiye DB constraint 500'üne bırakılmadan transaction içinde reddedilir.

## Wallet

- `GET /api/v1/wallet`
- `GET /api/v1/wallet/transactions`
- `GET /api/v1/organizations/:publicId/wallet`
- `GET /api/v1/organizations/:publicId/wallet/transactions`

Public wallet response internal ledger account id, debit/credit muhasebe detayı veya başka kullanıcı bilgisi döndürmez.

## EFT

- `POST /api/v1/wallet/bank-transfer-requests`
- `GET /api/v1/admin/finance/eft-requests`
- `POST /api/v1/admin/finance/eft-requests/:publicId/approve`
- `POST /api/v1/admin/finance/eft-requests/:publicId/reject`

Approve akışı platform EFT cash debit + user wallet liability credit ledger transaction üretir. Duplicate approve pending dışı state’te ikinci para hareketi üretmez.

## Provider Architecture

- `PaymentProviderAdapter` interface eklendi.
- PayTR adapter:
  - Callback hash doğrulaması: `merchant_oid + merchant_salt + status + total_amount` HMAC-SHA256/base64.
  - Kaynak: PayTR resmi iFrame API Step 2 ve callback dokümanları (`https://dev.paytr.com/en/iframe-api/iframe-api-2-adim`).
- Shopier adapter:
  - Resmi yardım sayfası API portalına yönlendiriyor; açık webhook signature detayı doğrulanamadı.
  - Bu nedenle webhook parse/verify para hareketi üretmeyecek şekilde kapalı.

## Secret Encryption

- Provider credentials DB’ye plaintext yazılmaz.
- `FINANCE_ENCRYPTION_KEY` ile AES-256-GCM envelope yaklaşımı kullanılır.
- API provider response’u credential değerlerini döndürmez, yalnız `credentialsMasked` ve version bilgisi döner.
- Credential update admin audit üretir.

## Webhook Security

- Webhook uniqueness: `(provider, provider_event_id)`.
- Payload hash saklanır, ham payload loglanmaz.
- Para yalnız adapter verification sonrası ledger’a geçer.
- Duplicate webhook aynı provider event id ile ikinci wallet credit üretmez.

## Auction Integration

- `POST /api/v1/admin/auctions/:publicId/payment/confirm-manual` artık ledger transaction oluşturur.
- Transaction:
  - debit `platform_cash_eft`
  - credit `platform_revenue`
- Confirm sonrası obligation `confirmed`, auction `awarded` olur.
- Bu fazda business balance payment servis metodu hazırlandı, ancak public/controller ödeme aksiyonu tam ürünleştirilmedi.

## Web

TR:

- `/cuzdan`
- `/cuzdan/islemler`
- `/cuzdan/bakiye-yukle`
- `/cuzdan/banka-transferi`
- `/kuruluslarim/:publicId/cuzdan`
- `/yonetim/finans`
- `/yonetim/finans/eft`
- `/yonetim/finans/odeme-saglayicilari`

EN/DE eş route iskeletleri eklendi. Para formatlama ve TL input dönüşümü string tabanlıdır; `parseFloat` kullanılmadı.

## Cache

- Finance API uçları controller seviyesinde `Cache-Control: no-store` döndürür.
- PWA service worker denylist wallet, finance, payment, EFT ve organization wallet route’ları için genişletildi.

## Doğrulama

Son teknik kabulde çalıştırılan ve geçen komutlar:

- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/finance/finance.integration.test.ts` — 1. koşu: 1 file, 9 tests passed.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/finance/finance.integration.test.ts` — 2. koşu: 1 file, 9 tests passed.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/auctions/auctions.integration.test.ts` — 1 file, 4 tests passed.
- `bash infrastructure/scripts/run-with-env.sh pnpm --filter @sosyospark/api exec vitest run --config vitest.integration.config.ts src/organizations/organizations.integration.test.ts` — 1 file, 5 tests passed.
- `pnpm --filter @sosyospark/api exec vitest run src/finance/payment-providers.test.ts` — 1 file, 3 tests passed.
- `pnpm format:check` — passed.
- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `pnpm build` — passed.
- `pnpm db:status` — passed; finance tabloları dahil tablolar listelendi ve migration 1-9 applied göründü.
- `git diff --check` — passed.

Son `git status --short`, beklenen Phase 13 modified/untracked dosya setini gösterdi; commit/push yapılmadı.

Finance integration testleri:

- `posts balanced double-entry ledger transactions and rejects invalid ledger writes atomically`
- `enforces ledger idempotency, reversal immutability and projection parity`
- `keeps user wallets isolated and prevents real concurrent double-spend`
- `handles EFT create, approve idempotency, reject and authorization boundaries`
- `keeps provider credentials masked, encrypted and disabled providers inert`
- `accepts verified PayTR success once and rejects invalid, duplicate or mismatched callbacks`
- `keeps Shopier webhook verification disabled without synthetic signature logic`
- `settles auction payments through business wallet and manual EFT without duplicate ledger movement`
- `sets no-store finance responses, hides internal IDs and exposes no transfer or cash-out route`

Kritik sonuçlar:

- Ledger balanced double-entry, unbalanced/zero/negative rejection, idempotency same payload, idempotency payload mismatch, immutable reversal, duplicate reversal rejection ve projection parity gerçek PostgreSQL üzerinde doğrulandı.
- Wallet create-on-demand tek hesap, kullanıcı izolasyonu, yetersiz bakiye rejection, başarısız debit sonrası ledger/projection rollback ve 10 gerçek paralel debit altında double-spend oluşmaması doğrulandı. 5000 kuruş bakiyeden 10 x 1000 kuruş paralel debit senaryosunda 5 işlem başarılı, 5 işlem reddedildi; final bakiye 0 ve negatif bakiye oluşmadı.
- EFT request oluşturma, super admin approve, tekrar/paralel approve idempotency, reject hareket üretmemesi, yetkisiz approve/reject 403 ve approved request'in sonradan reject edilememesi doğrulandı.
- Disabled PayTR provider payment intent başlatmadı; provider credentials API response'unda maskeli döndü ve DB'de plaintext secret bulunmadı.
- Geçersiz PayTR callback, duplicate event, amount/currency/reference mismatch ve verified success once davranışları doğrulandı.
- Shopier webhook doğrulaması güvenli şekilde disabled kaldı; uydurma signature implementasyonu eklenmedi.
- Business wallet obligation payment, insufficient business balance rejection, duplicate obligation payment idempotency, manual EFT confirmation ledger transaction, duplicate confirmation idempotency, successful payment sonrası auction `awarded`, payment default sonrası ledger hareketi olmaması doğrulandı.
- Finance endpointleri `Cache-Control: no-store` döndürdü; wallet API response'larında internal ledger account id sızmadı; transfer/cash-out endpointlerinin bulunmadığı 404 ile doğrulandı.

Bulunan ve düzeltilen gerçek production hataları:

- Wallet/business wallet debit projection DB check violation üzerinden 500 üretebiliyordu. Projection update atomik non-negative update + domain error olacak şekilde düzeltildi.
- Finance admin audit metadata raw object olarak postgres-js'e verildiği için provider config update 500 dönebiliyordu. Metadata JSONB serialize/cast ile düzeltildi.
- Önceki Phase 13 implementasyon doğrulamasında auction manual confirm pending olmayan eski obligation'ı seçebiliyordu; pending obligation filtresi eklendi.
- Önceki Phase 13 implementasyon doğrulamasında wallet projection platform asset/revenue hesaplarına da yazılıyordu; projection yalnız wallet liability hesaplarına daraltıldı.
- Migration journal, geliştirme DB'sinde uygulanmış Phase 12 gerçeğiyle uyumlu hale getirildi.

Notlar:

- Integration komutları sandbox içinde PostgreSQL bağlantısında `connect EPERM 127.0.0.1:5432` verdiği için dış sandbox onayıyla çalıştırıldı.
- `db:status` sandbox içinde `tsx` IPC `/tmp` pipe `EPERM` verebildiği için dış sandbox onayıyla çalıştırılması gerekir.

## Bilinen Sınırlamalar

- Online provider createPayment gerçek dış sağlayıcı çağrısı yapmıyor; intent ve verified webhook sonrası ledger akışı altyapı seviyesinde hazır.
- Shopier webhook signature resmi teknik detayı doğrulanmadığı için adapter para hareketi üretmeyecek şekilde kapalı.
- Provider credentials için key env tabanlıdır; production secret manager bağlantısı ayrıca yapılmalı.
- Finance web ekranları temel işlevsel iskelet seviyesindedir; ayrıntılı browser/screenshot QA yapılmadı.

## Çalıştırılmayanlar

- Detaylı browser QA.
- Screenshot QA.
- Gerçek PayTR/Shopier sandbox ödeme denemesi.
- Tam acceptance kapsamındaki tüm finance concurrency testleri.

## Git

Commit veya push yapılmadı.
