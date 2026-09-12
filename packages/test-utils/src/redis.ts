import { Redis } from 'ioredis';
import { buildRedisUrl, loadRedisEnv } from '@sosyospark/config';

export async function pingRedis(source: NodeJS.ProcessEnv = process.env): Promise<{
  ok: true;
  latencyMs: number;
}> {
  const env = loadRedisEnv(source);
  const client = new Redis(buildRedisUrl(env), {
    maxRetriesPerRequest: 1,
    connectTimeout: 5_000,
    lazyConnect: true,
    enableReadyCheck: true,
  });

  try {
    const started = Date.now();
    await client.connect();
    const pong = await client.ping();
    if (pong !== 'PONG') {
      throw new Error('Unexpected Redis ping response');
    }
    return { ok: true as const, latencyMs: Date.now() - started };
  } finally {
    client.disconnect();
  }
}
