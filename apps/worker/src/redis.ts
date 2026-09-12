import type { WorkerEnv } from '@sosyospark/config';
import { buildRedisUrl } from '@sosyospark/config';
import { Redis } from 'ioredis';

export function createRedisConnection(env: WorkerEnv): Redis {
  return new Redis(buildRedisUrl(env), {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times: number) {
      if (times > 10) {
        return null;
      }
      return Math.min(times * 200, 2_000);
    },
  });
}

export async function verifyRedisConnection(connection: Redis): Promise<void> {
  const pong = await connection.ping();
  if (pong !== 'PONG') {
    throw new Error('Redis ping failed');
  }
}
