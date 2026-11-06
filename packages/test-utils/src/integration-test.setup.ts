/**
 * Entegrasyon testleri gerçek servislere bağlanır. Bu dosya, testlerin canlı
 * bir PostgreSQL'e bağlanmasını engeller.
 *
 * Ayrıntı için `apps/api/src/integration-test.setup.ts`: `.env.local` canlı
 * veritabanını gösterirken entegrasyon paketleri doğrudan canlıya yazdı.
 *
 * Bu paket yalnızca MinIO/Redis testleri içerse de aynı koruma burada da
 * uygulanır; böylece ileride eklenecek bir PostgreSQL testi sessizce canlıya
 * yazamaz (denetim BULGU-05).
 */
import { existsSync } from 'node:fs';

const PRODUCTION_DATABASE_NAMES = new Set(['sosyospark', 'sosyospark_production', 'postgres']);

/**
 * `CI_DISPOSABLE_SERVICES` tek başına yeterli değildir: üretim sunucusunda bu
 * değişkenin yanlışlıkla tanımlanması korumayı tamamen açardı. Kaçış yolu
 * üretim dağıtım kökünün bu makinede bulunmamasına da bağlıdır.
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
}
