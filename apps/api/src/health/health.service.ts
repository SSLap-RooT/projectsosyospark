import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import {
  healthLiveResponseSchema,
  healthReadyResponseSchema,
  type HealthLiveResponse,
  type HealthReadyResponse,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { checkMinio, checkPostgres, checkRedis } from './dependency-checks.js';

@Injectable()
export class HealthService {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(DATABASE_CLIENT) private readonly db: DatabaseClient,
  ) {}

  live(): HealthLiveResponse {
    return healthLiveResponseSchema.parse({
      status: 'ok',
      service: 'api',
      version: this.env.APP_VERSION,
      timestamp: new Date().toISOString(),
    });
  }

  async ready(): Promise<{ body: HealthReadyResponse; ok: boolean }> {
    const checks = await Promise.all([
      checkPostgres(this.db),
      checkRedis(this.env),
      checkMinio(this.env),
    ]);

    const ok = checks.every((check) => check.status === 'up');
    const body = healthReadyResponseSchema.parse({
      status: ok ? 'ready' : 'not_ready',
      service: 'api',
      version: this.env.APP_VERSION,
      timestamp: new Date().toISOString(),
      checks,
    });

    return { body, ok };
  }
}
