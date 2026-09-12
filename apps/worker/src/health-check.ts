import { Queue } from 'bullmq';
import { loadWorkerEnv } from '@sosyospark/config';
import { createWorkerLogger } from './logger.js';
import { createRedisConnection, verifyRedisConnection } from './redis.js';

async function main(): Promise<void> {
  const env = loadWorkerEnv();
  const logger = createWorkerLogger(env.LOG_LEVEL);
  const connection = createRedisConnection(env);

  try {
    await verifyRedisConnection(connection);

    const queue = new Queue('sosyospark-health', { connection });
    await queue.waitUntilReady();
    await verifyRedisConnection(connection);

    await queue.close();
    logger.info({ msg: 'worker_health_ok' });
    process.exitCode = 0;
  } catch (error) {
    logger.error({
      msg: 'worker_health_failed',
      error: error instanceof Error ? error.message : 'unknown',
    });
    process.exitCode = 1;
  } finally {
    connection.disconnect();
  }
}

void main();
