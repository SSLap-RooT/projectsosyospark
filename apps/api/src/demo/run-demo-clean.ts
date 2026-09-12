import { loadApiEnv } from '@sosyospark/config';
import { createDatabaseClient } from '@sosyospark/database';
import { buildDatabaseUrl } from '@sosyospark/config';
import { assertDemoSeedAllowed } from './demo-env.js';
import { cleanDemoContent } from './demo-clean.js';

async function main() {
  assertDemoSeedAllowed();
  const env = loadApiEnv(process.env);
  if (env.NODE_ENV === 'production') {
    throw new Error('SOSYOSPARK demo seed/clean is development-only and refused to run.');
  }

  const db = createDatabaseClient({ connectionString: buildDatabaseUrl(env) });
  try {
    const result = await cleanDemoContent(db);
    console.log('SOSYOSPARK development demo data cleaned.');
    console.log(
      `Removed users=${result.users} groups=${result.groups} events=${result.events} posts=${result.posts} organizations=${result.organizations}`,
    );
    console.log('Ledger rows created by demo ads were left in place (append-only finance).');
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
