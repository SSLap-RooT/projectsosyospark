import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { healthLiveResponseSchema, healthReadyResponseSchema } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

describe('API health integration', () => {
  let created: CreatedApi;

  beforeAll(async () => {
    const env = loadApiEnv(process.env);
    created = await createApiApp(env);
    await created.app.init();
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  it('returns 200 for live endpoint', async () => {
    const response = await request(created.app.getHttpServer()).get('/api/v1/health/live');
    expect(response.status).toBe(200);
    const body = healthLiveResponseSchema.parse(response.body);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('api');
  });

  it('returns 200 for ready endpoint when dependencies are up', async () => {
    const response = await request(created.app.getHttpServer()).get('/api/v1/health/ready');
    expect(response.status).toBe(200);
    const body = healthReadyResponseSchema.parse(response.body);
    expect(body.status).toBe('ready');
    expect(body.checks.every((check) => check.status === 'up')).toBe(true);
  });

  it('returns 503 for ready endpoint when a dependency is down', async () => {
    const env = loadApiEnv(process.env);
    const failingDb: DatabaseClient = {
      sql: created.db.sql,
      db: created.db.db,
      ping: async () => {
        throw new Error('connection refused');
      },
      close: async () => undefined,
    };

    const failing = await createApiApp(env, { databaseClient: failingDb });
    await failing.app.init();

    try {
      const response = await request(failing.app.getHttpServer()).get('/api/v1/health/ready');
      expect(response.status).toBe(503);
      const body = healthReadyResponseSchema.parse(response.body);
      expect(body.status).toBe('not_ready');
      expect(
        body.checks.some((check) => check.name === 'postgres' && check.status === 'down'),
      ).toBe(true);
      expect(JSON.stringify(response.body)).not.toMatch(/password|postgresql:\/\//i);
    } finally {
      await failing.app.close();
    }
  });
});
