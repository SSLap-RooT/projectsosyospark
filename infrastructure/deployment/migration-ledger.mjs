// Deployment-only ordered evidence. Never infer an empty ledger on query failure.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
let sql;
try {
  const root = process.argv[2];
  const require = createRequire(root + '/packages/database/package.json');
  const postgres = require('postgres');
  const { buildDatabaseUrl, loadDatabaseEnv } = await import(
    pathToFileURL(root + '/packages/config/dist/index.js')
  );
  sql = postgres(buildDatabaseUrl(loadDatabaseEnv()), {
    max: 1,
    prepare: false,
    connection: { default_transaction_read_only: 'on' },
    onnotice: () => {},
  });
  const rows = await sql.begin('read only', async (tx) => {
    const [mode] = await tx`show transaction_read_only`;
    if (mode.transaction_read_only !== 'on') throw new Error('Read-only required');
    return await tx`select id, hash, created_at from drizzle.__drizzle_migrations
      order by created_at, id`;
  });
  const report = rows.map((row) => ({
    id: Number(row.id),
    hash: row.hash,
    created_at: Number(row.created_at),
  }));
  if (report.some((row) => !Number.isSafeInteger(row.id) || !Number.isSafeInteger(row.created_at)))
    throw new Error('Invalid ledger integer');
  console.log(JSON.stringify(report));
} catch {
  process.exitCode = 1;
} finally {
  if (sql) await sql.end({ timeout: 3 });
}
