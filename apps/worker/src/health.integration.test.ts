import { afterAll, describe, expect, it } from 'vitest';
import { Queue } from 'bullmq';
import { loadWorkerEnv } from '@sosyospark/config';
import { createRedisConnection, verifyRedisConnection } from './redis.js';

const env = loadWorkerEnv(process.env);
const connection = createRedisConnection(env);

afterAll(() => {
  connection.disconnect();
});

describe('worker redis/bullmq health', () => {
  it('verifies redis and bullmq connectivity', async () => {
    await expect(verifyRedisConnection(connection)).resolves.toBeUndefined();

    const queue = new Queue('sosyospark-health-test', { connection });
    await expect(queue.waitUntilReady()).resolves.toBeDefined();
    await expect(verifyRedisConnection(connection)).resolves.toBeUndefined();
    await queue.close();
  });
});
