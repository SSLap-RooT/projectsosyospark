import { defineConfig } from 'drizzle-kit';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';

const env = loadDatabaseEnv();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: buildDatabaseUrl(env),
  },
  strict: true,
  verbose: true,
});
