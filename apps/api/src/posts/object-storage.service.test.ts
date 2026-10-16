import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ObjectStorageService } from './object-storage.service.js';

const env = {
  MINIO_ENDPOINT: '127.0.0.1',
  MINIO_PORT: 9000,
  MINIO_REGION: 'us-east-1',
  MINIO_ACCESS_KEY: 'fixture-only',
  MINIO_SECRET_KEY: 'fixture-only',
  MINIO_BUCKET: 'fixture-only',
};

async function read(service: ObjectStorageService, key: string, original = false) {
  const result = await service.getObject(key, { original });
  const chunks: Buffer[] = [];
  for await (const chunk of result.file.getStream()) chunks.push(Buffer.from(chunk as Uint8Array));
  return { contentType: result.contentType, body: Buffer.concat(chunks) };
}

describe('object storage legacy delivery', () => {
  afterEach(() => vi.restoreAllMocks());

  it('serves old avatars as small WebP, deduplicates storage reads and never rewrites originals', async () => {
    const original = await sharp({
      create: { width: 2400, height: 1600, channels: 3, background: '#123456' },
    })
      .png()
      .toBuffer();
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async () => ({
      Body: Readable.from(original),
      ContentType: 'image/png',
    })) as never);
    const storage = new ObjectStorageService(env as never);
    const results = await Promise.all([
      read(storage, 'avatars/user/old.png'),
      read(storage, 'avatars/user/old.png'),
    ]);
    expect(results[0]!.contentType).toBe('image/webp');
    expect(results[0]!.body.length).toBeLessThan(original.length);
    const metadata = await sharp(results[0]!.body).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBe(512);
    expect(results[1]!.body).toEqual(results[0]!.body);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toBeInstanceOf(GetObjectCommand);
    await read(storage, 'avatars/user/old.png');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('streams private document bytes, existing WebP and videos without transformation/cache', async () => {
    const original = Buffer.from('exact private bytes');
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async () => ({
      Body: Readable.from(original),
      ContentType: 'application/octet-stream',
    })) as never);
    const storage = new ObjectStorageService(env as never);
    for (const key of [
      'organization-documents/id/file.png',
      'avatars/id/current.webp',
      'stories/id/video.mp4',
    ]) {
      expect((await read(storage, key)).body).toEqual(original);
      expect((await read(storage, key)).body).toEqual(original);
    }
    expect(send).toHaveBeenCalledTimes(6);
  });

  it('invalidates a derivative when an object is replaced or deleted', async () => {
    const original = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#123456' },
    })
      .png()
      .toBuffer();
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async (
      command: unknown,
    ) => {
      if (command instanceof GetObjectCommand)
        return { Body: Readable.from(original), ContentType: 'image/png' };
      return {};
    }) as never);
    const storage = new ObjectStorageService(env as never);
    const key = 'covers/user/old.png';
    await read(storage, key);
    await storage.putObject({ key, body: original, mimeType: 'image/png' });
    await read(storage, key);
    await storage.deleteObject(key);
    await read(storage, key);
    expect(send.mock.calls.filter(([command]) => command instanceof GetObjectCommand)).toHaveLength(
      3,
    );
    expect(send.mock.calls.filter(([command]) => command instanceof PutObjectCommand)).toHaveLength(
      1,
    );
  });

  it('rejects corrupt legacy rasters instead of caching an invalid conversion', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async () => ({
      Body: Readable.from(Buffer.from('invalid image data')),
      ContentType: 'image/png',
    })) as never);
    const storage = new ObjectStorageService(env as never);
    await expect(read(storage, 'avatars/user/broken.png')).rejects.toThrow(
      'MEDIA_UNSUPPORTED_TYPE',
    );
    await expect(read(storage, 'avatars/user/broken.png')).rejects.toThrow(
      'MEDIA_UNSUPPORTED_TYPE',
    );
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('can serve exact originals for moderation evidence without using the derivative cache', async () => {
    const original = Buffer.from('exact evidence bytes');
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async () => ({
      Body: Readable.from(original),
      ContentType: 'image/png',
    })) as never);
    const storage = new ObjectStorageService(env as never);
    expect((await read(storage, 'posts/id/old.png', true)).body).toEqual(original);
    expect((await read(storage, 'posts/id/old.png', true)).body).toEqual(original);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('bounds source buffering and does not retain an oversized source', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async () => ({
      Body: Readable.from(Buffer.alloc(16 * 1024 * 1024 + 1)),
      ContentType: 'image/png',
    })) as never);
    const storage = new ObjectStorageService(env as never);
    await expect(read(storage, 'avatars/id/oversized.png')).rejects.toThrow(
      'MEDIA_IMAGE_TOO_LARGE',
    );
    await expect(read(storage, 'avatars/id/oversized.png')).rejects.toThrow(
      'MEDIA_IMAGE_TOO_LARGE',
    );
    expect(send).toHaveBeenCalledTimes(2);
  });
});
