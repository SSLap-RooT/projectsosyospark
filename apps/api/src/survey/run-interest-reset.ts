import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createDatabaseClient } from '@sosyospark/database';
import { interestResetPlan, resetInterestCatalog } from './interest-catalog-reset.js';

// Intentionally no env loader or application bootstrap. No production fallback.
const args = process.argv.slice(2);
const apply = args[0] === '--apply';
if (args.length !== 1 || (!apply && args[0] !== '--plan')) throw new Error('Use --plan or --apply');
const connectionString = process.env.INTEREST_RESET_DATABASE_URL;
if (!connectionString) throw new Error('Explicit INTEREST_RESET_DATABASE_URL required');
const database = createDatabaseClient({ connectionString, max: 1, connectTimeout: 5 });
try {
  if (!apply) {
    const plan = await database.sql.begin(
      'read only, isolation level repeatable read',
      interestResetPlan,
    );
    console.log(JSON.stringify({ dryRun: true, ...plan }));
  } else {
    if (process.env.INTEREST_RESET_WRITE !== 'DELETE_OLD_INTEREST_CATALOG_AND_POSTS')
      throw new Error('Explicit reset confirmation required');
    const backup = process.env.INTEREST_RESET_BACKUP_FILE;
    if (!backup || process.env.INTEREST_RESET_RESTORE_VERIFIED !== 'YES')
      throw new Error('Restore-tested full backup required');
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(backup)) hash.update(chunk);
    const backupSha256 = hash.digest('hex');
    if (backupSha256 !== process.env.INTEREST_RESET_BACKUP_SHA256)
      throw new Error('Backup checksum mismatch');
    const result = await database.sql.begin((sql) =>
      resetInterestCatalog(sql, {
        actorUserId: process.env.INTEREST_RESET_ACTOR_USER_ID ?? '',
        expectedFingerprint: process.env.INTEREST_RESET_EXPECTED_FINGERPRINT ?? '',
        backupSha256,
        restoreVerified: true,
      }),
    );
    console.log(JSON.stringify({ applied: true, ...result }));
  }
} catch {
  // Never expose connection strings or row contents on failure.
  console.error(
    'Interest reset failed; transaction rolled back. Verify backup, actor, plan and single-run marker.',
  );
  process.exitCode = 1;
} finally {
  await database.close();
}
