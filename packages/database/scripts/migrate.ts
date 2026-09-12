import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const env = loadDatabaseEnv();
const url = buildDatabaseUrl(env);
const migrationsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), '../drizzle');

const sql = postgres(url, { max: 1, prepare: false });
const db = drizzle(sql);

try {
  await migrate(db, { migrationsFolder });
  console.log('Migrations applied successfully');
} finally {
  await sql.end({ timeout: 5 });
}
