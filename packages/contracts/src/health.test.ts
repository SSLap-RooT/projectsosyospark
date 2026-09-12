import { describe, expect, it } from 'vitest';
import { healthLiveResponseSchema, healthReadyResponseSchema } from './health.js';

describe('health contracts', () => {
  it('accepts a valid live response', () => {
    const parsed = healthLiveResponseSchema.parse({
      status: 'ok',
      service: 'api',
      version: '0.1.0',
      timestamp: '2026-07-25T00:00:00.000Z',
    });
    expect(parsed.status).toBe('ok');
  });

  it('accepts a ready response with dependency checks', () => {
    const parsed = healthReadyResponseSchema.parse({
      status: 'ready',
      service: 'api',
      version: '0.1.0',
      timestamp: '2026-07-25T00:00:00.000Z',
      checks: [
        { name: 'postgres', status: 'up', latencyMs: 2 },
        { name: 'redis', status: 'up', latencyMs: 1 },
        { name: 'minio', status: 'up', latencyMs: 5 },
      ],
    });
    expect(parsed.checks).toHaveLength(3);
  });

  it('rejects secret-like connection strings in error fields beyond max length', () => {
    const result = healthReadyResponseSchema.safeParse({
      status: 'not_ready',
      service: 'api',
      version: '0.1.0',
      timestamp: '2026-07-25T00:00:00.000Z',
      checks: [
        {
          name: 'postgres',
          status: 'down',
          error: 'x'.repeat(201),
        },
      ],
    });
    expect(result.success).toBe(false);
  });
});
