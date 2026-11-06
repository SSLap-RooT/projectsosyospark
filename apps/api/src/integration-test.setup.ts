import { existsSync } from 'node:fs';
/**
 * Entegrasyon testleri gerçek bir PostgreSQL'e yazar. Bu dosya, testlerin
 * canlı veritabanına bağlanmasını engeller.
 *
 * Neden gerekli: `.env.local` içindeki `POSTGRES_DB` canlı veritabanını
 * gösterirken `run-with-env.sh … vitest --config vitest.integration.config.ts`
 * testleri doğrudan canlıya yazdı (2026-11-05: test paketleri canlıya 258
 * kullanıcı ve ~100 kuruluş ekledi). Testler artık ya açıkça tek kullanımlık
 * bir veritabanına ya da `TEST_DATABASE_URL` ile verilen ayrı bir veritabanına
 * bağlanır; canlı adı görürse hiç başlamaz.
 *
 * Önemli: `TEST_DATABASE_URL` yalnızca "tanımlı mı" diye kontrol edilmez,
 * bağlantı gerçekten o veritabanına yönlendirilir. Aksi hâlde değişkenin boş
 * yere durması testi yine canlıya yazdırıyordu.
 */
const INTEGRATION_ORIGIN = 'http://127.0.0.1:3000';

process.env.NODE_ENV = 'test';
process.env.APP_ORIGIN = INTEGRATION_ORIGIN;
process.env.CORS_ORIGIN = INTEGRATION_ORIGIN;

/** Canlı ortamda kullanılan veritabanı adları. */
const PRODUCTION_DATABASE_NAMES = new Set(['sosyospark', 'sosyospark_production', 'postgres']);

/**
 * Yalnız release gate/CI'da, servisler tek kullanımlık olarak ayağa kalkarken
 * doğrudur. Elle `run-with-env.sh` çağrısında tanımlı değildir; böylece
 * geliştiricinin `.env.local` dosyası canlıyı gösteriyorsa testler durur.
 */
/**
 * Denetim BULGU-05: `CI_DISPOSABLE_SERVICES` tek başına korumayı devre dışı
 * bırakmamalı. Üretim sunucusunda bu değişkenin yanlışlıkla (veya bir betik
 * tarafından) tanımlanması, testleri yeniden canlı veritabanına yazdırırdı —
 * P0 olayının birebir tekrarı.
 *
 * Bu yüzden kaçış yolu artık iki bağımsız koşula bağlı:
 *   1. `CI_DISPOSABLE_SERVICES=true`
 *   2. Üretim dağıtım kökünün (`/opt/sosyospark`) bu makinede BULUNMAMASI
 *
 * Gerçek CI, izole bir ad alanında çalışır ve orada `/opt/sosyospark` yoktur
 * (`infrastructure/validation/inside.py` bunu ayrıca doğrular). Üretim
 * sunucusunda ise dizin vardır; dolayısıyla kaçış yolu orada hiçbir zaman
 * açılmaz ve üretim veritabanı adı her koşulda reddedilir.
 */
const disposableServices =
  (process.env.CI_DISPOSABLE_SERVICES ?? '').trim().toLowerCase() === 'true' &&
  !existsSync('/opt/sosyospark');

function databaseNameFromUrl(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, '')).toLowerCase();
  } catch {
    throw new Error(`TEST_DATABASE_URL is not a valid URL: "${url}".`);
  }
}

const explicitTestDatabaseUrl = (process.env.TEST_DATABASE_URL ?? '').trim();

if (explicitTestDatabaseUrl) {
  const testDatabaseName = databaseNameFromUrl(explicitTestDatabaseUrl);

  if (!disposableServices && PRODUCTION_DATABASE_NAMES.has(testDatabaseName)) {
    throw new Error(
      [
        'Refusing to run integration tests against a production database.',
        `TEST_DATABASE_URL points at "${testDatabaseName}".`,
        'Point TEST_DATABASE_URL at a disposable test database (for example sosyospark_test).',
      ].join(' '),
    );
  }

  // Bağlantıyı gerçekten yönlendir: uygulama `DATABASE_URL` varsa onu kullanır,
  // ayrıca `POSTGRES_DB` okuyan yerler için adı da güncelle.
  process.env.DATABASE_URL = explicitTestDatabaseUrl;
  process.env.POSTGRES_DB = testDatabaseName;
} else if (!disposableServices) {
  const databaseName = (process.env.POSTGRES_DB ?? '').trim().toLowerCase();

  if (PRODUCTION_DATABASE_NAMES.has(databaseName)) {
    throw new Error(
      [
        'Refusing to run integration tests against a production database.',
        `POSTGRES_DB is "${databaseName}".`,
        'Point POSTGRES_DB at a disposable test database (for example sosyospark_test)',
        'or set TEST_DATABASE_URL, before running the integration suite.',
      ].join(' '),
    );
  }

  if (!databaseName) {
    throw new Error('POSTGRES_DB is not set; integration tests need a disposable database.');
  }
}
