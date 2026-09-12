import 'reflect-metadata';
import { createDatabaseClient } from '@sosyospark/database';
import { PassportRepository } from './passport.repository.js';
import { backfillPassport, parseBackfillOptions } from './passport-backfill.js';

// Deliberately no shared env loader, application bootstrap, notification, or production fallback.
const options = parseBackfillOptions(process.argv.slice(2));
const connectionString = process.env.PASSPORT_DATABASE_URL;
if (!connectionString)
  throw new Error('Açık PASSPORT_DATABASE_URL zorunludur; otomatik ortam yüklenmez.');
if (!options.dryRun && process.env.PASSPORT_BACKFILL_WRITE !== 'YES') {
  throw new Error('Yazma için PASSPORT_BACKFILL_WRITE=YES ayrıca gereklidir.');
}
const database = createDatabaseClient({ connectionString, max: 1, connectTimeout: 5 });
try {
  if (options.dryRun) await database.sql`set default_transaction_read_only = on`;
  await database.sql`set statement_timeout = '10s'`;
  const repository = new PassportRepository(database);
  const result = await backfillPassport(
    repository,
    {
      sync: (userId, settings) => repository.sync(userId, settings?.dryRun ?? true),
    },
    options,
  );
  console.log(JSON.stringify(result));
} catch {
  console.error(
    'Pasaport backfill başarısız. Bağlantı bilgileri güvenlik nedeniyle yazdırılmadı. Yeniden çalıştırmak güvenlidir.',
  );
  process.exitCode = 1;
} finally {
  await database.close();
}
