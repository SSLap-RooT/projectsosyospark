import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import type { ApiEnv } from '@sosyospark/config';
import { buildRedisUrl } from '@sosyospark/config';
import type { DependencyCheck } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { Redis } from 'ioredis';

function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.replace(/\s+/g, ' ').trim();
    return message.slice(0, 120) || 'Unavailable';
  }
  return 'Unavailable';
}

export async function checkPostgres(db: DatabaseClient): Promise<DependencyCheck> {
  try {
    const result = await db.ping();
    return { name: 'postgres', status: 'up', latencyMs: result.latencyMs };
  } catch (error) {
    return { name: 'postgres', status: 'down', error: safeErrorMessage(error) };
  }
}

export async function checkRedis(env: ApiEnv): Promise<DependencyCheck> {
  const client = new Redis(buildRedisUrl(env), {
    maxRetriesPerRequest: 1,
    connectTimeout: 3_000,
    lazyConnect: true,
    enableReadyCheck: true,
  });

  try {
    const started = Date.now();
    await client.connect();
    const pong = await client.ping();
    if (pong !== 'PONG') {
      return { name: 'redis', status: 'down', error: 'Unexpected ping response' };
    }
    return { name: 'redis', status: 'up', latencyMs: Date.now() - started };
  } catch (error) {
    return { name: 'redis', status: 'down', error: safeErrorMessage(error) };
  } finally {
    client.disconnect();
  }
}

export async function checkMinio(env: ApiEnv): Promise<DependencyCheck> {
  const client = new S3Client({
    region: env.MINIO_REGION,
    endpoint: `${env.MINIO_USE_SSL ? 'https' : 'http'}://${env.MINIO_ENDPOINT}:${env.MINIO_PORT}`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.MINIO_ACCESS_KEY,
      secretAccessKey: env.MINIO_SECRET_KEY,
    },
  });

  try {
    const started = Date.now();
    await client.send(new HeadBucketCommand({ Bucket: env.MINIO_BUCKET }));
    return { name: 'minio', status: 'up', latencyMs: Date.now() - started };
  } catch (error) {
    return { name: 'minio', status: 'down', error: safeErrorMessage(error) };
  } finally {
    client.destroy();
  }
}
