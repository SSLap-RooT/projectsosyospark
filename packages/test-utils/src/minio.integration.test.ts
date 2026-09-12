import { describe, expect, it } from 'vitest';
import { pingMinio } from './minio.js';

describe('minio connection', () => {
  it('connects and finds the private bucket', async () => {
    const result = await pingMinio(process.env);
    expect(result.ok).toBe(true);
    expect(result.privateBucket).toBe(true);
    expect(result.bucket.length).toBeGreaterThan(0);
  });
});
