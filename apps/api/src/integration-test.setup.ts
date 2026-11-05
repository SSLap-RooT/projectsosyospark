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
const disposableServices =
  (process.env.CI_DISPOSABLE_SERVICES ?? '').trim().toLowerCase() === 'true';

const databaseName = (process.env.POSTGRES_DB ?? '').trim().toLowerCase();
const explicitTestDatabaseUrl = Boolean((process.env.TEST_DATABASE_URL ?? '').trim());

if (
  !disposableServices &&
  !explicitTestDatabaseUrl &&
  PRODUCTION_DATABASE_NAMES.has(databaseName)
) {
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
