import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { loadObjectStorageEnv } from '@sosyospark/config';

export async function pingMinio(source: NodeJS.ProcessEnv = process.env): Promise<{
  ok: true;
  latencyMs: number;
  bucket: string;
  privateBucket: true;
}> {
  const env = loadObjectStorageEnv(source);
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
    return {
      ok: true as const,
      latencyMs: Date.now() - started,
      bucket: env.MINIO_BUCKET,
      privateBucket: true as const,
    };
  } finally {
    client.destroy();
  }
}
