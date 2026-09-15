// Read-only DB evidence only; does not exercise authenticated HTTP (session touch).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { verify } from './auth-eligibility.mjs';
import { assertReviewed } from './auth-runtime-guard.mjs';
const root = fs.realpathSync('/opt/sosyospark/current');
const require = createRequire(root + '/packages/database/package.json');
const postgres = require('postgres');
let sql;
try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  // Fail closed on unreviewed runtime changes; equivalence is tested against this
  // exact compiled resolver, not a second evolving interpretation of auth rules.
  const reviewed = JSON.parse(
    fs.readFileSync(new URL('./auth-runtime-review.json', import.meta.url)),
  );
  assertReviewed(root, reviewed);
  const { hashSessionToken } = await import(
    pathToFileURL(root + '/apps/api/dist/auth/lib/session-token.js')
  );
  const { isSessionExpired } = await import(
    pathToFileURL(root + '/apps/api/dist/auth/lib/session-expiry.js')
  );
  const hash = hashSessionToken(input.ADMIN_SMOKE_SESSION_TOKEN, process.env.SESSION_SECRET);
  const { buildDatabaseUrl, loadDatabaseEnv } = await import(
    pathToFileURL(root + '/packages/config/dist/index.js')
  );
  sql = postgres(buildDatabaseUrl(loadDatabaseEnv()), {
    max: 1,
    prepare: false,
    connection: { default_transaction_read_only: 'on' },
    onnotice: () => {},
  });
  const report = await sql.begin('read only', async (tx) => {
    const [mode] = await tx`show transaction_read_only`;
    if (mode.transaction_read_only !== 'on') throw new Error('Read-only required');
    return {
      classification: (await verify(tx, hash, isSessionExpired)) ? 'PASS' : 'CREDENTIAL_FAILURE',
    };
  });
  console.log(JSON.stringify(report));
} catch {
  console.log(JSON.stringify({ classification: 'SMOKE_INFRASTRUCTURE' }));
  process.exitCode = 1;
} finally {
  if (sql) await sql.end({ timeout: 3 });
}
