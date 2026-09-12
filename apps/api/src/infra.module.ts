import { Global, Module, type DynamicModule, type Type } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type { DatabaseClient } from '@sosyospark/database';
import type { AppLogger } from './logging/logger.js';
import { API_ENV, APP_LOGGER, DATABASE_CLIENT } from './tokens.js';

export function createInfrastructureModule(
  env: ApiEnv,
  db: DatabaseClient,
  logger: AppLogger,
): Type<unknown> {
  @Global()
  @Module({
    providers: [
      { provide: API_ENV, useValue: env },
      { provide: DATABASE_CLIENT, useValue: db },
      { provide: APP_LOGGER, useValue: logger },
    ],
    exports: [API_ENV, DATABASE_CLIENT, APP_LOGGER],
  })
  class InfrastructureModule {}

  return InfrastructureModule;
}

export function createInfrastructureDynamicModule(
  env: ApiEnv,
  db: DatabaseClient,
  logger: AppLogger,
): DynamicModule {
  return {
    module: class InfrastructureDynamicModule {},
    global: true,
    providers: [
      { provide: API_ENV, useValue: env },
      { provide: DATABASE_CLIENT, useValue: db },
      { provide: APP_LOGGER, useValue: logger },
    ],
    exports: [API_ENV, DATABASE_CLIENT, APP_LOGGER],
  };
}
