import { afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient } from './client.js';

const env = loadDatabaseEnv(process.env);
const client = createDatabaseClient({
  connectionString: buildDatabaseUrl(env),
  max: 1,
});

afterAll(async () => {
  await client.close();
});

describe('database ping', () => {
  it('pings PostgreSQL successfully', async () => {
    const result = await client.ping();
    expect(result.ok).toBe(true);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });
});
