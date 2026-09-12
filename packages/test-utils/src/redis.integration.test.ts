import { describe, expect, it } from 'vitest';
import { pingRedis } from './redis.js';

describe('redis connection', () => {
  it('pings Redis successfully', async () => {
    const result = await pingRedis(process.env);
    expect(result.ok).toBe(true);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });
});
