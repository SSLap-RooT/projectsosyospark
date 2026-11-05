/**
 * Entegrasyon testleri gerçek bir PostgreSQL'e yazar. Bu dosya, testlerin
 * canlı veritabanına bağlanmasını engeller.
 *
 * Ayrıntı için `apps/api/src/integration-test.setup.ts`: `.env.local` canlı
 * veritabanını gösterirken entegrasyon paketleri doğrudan canlıya yazdı.
 */
const PRODUCTION_DATABASE_NAMES = new Set(['sosyospark', 'sosyospark_production', 'postgres']);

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
