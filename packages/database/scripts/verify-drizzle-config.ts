import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';

/**
 * Validates Drizzle-related env/config without generating migrations.
 */
const env = loadDatabaseEnv();
const url = buildDatabaseUrl(env);

if (!url.startsWith('postgresql://')) {
  throw new Error('DATABASE URL must use postgresql scheme');
}

// Confirm drizzle-kit is resolvable without writing migration artifacts.
await import('drizzle-kit');

console.log('drizzle config ok');
