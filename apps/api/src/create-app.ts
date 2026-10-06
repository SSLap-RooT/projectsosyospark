import { Module, type INestApplication, type NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ApiEnv } from '@sosyospark/config';
import { buildDatabaseUrl } from '@sosyospark/config';
import { createDatabaseClient, type DatabaseClient } from '@sosyospark/database';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { correlationIdMiddleware } from './common/correlation-id.middleware.js';
import { SafeHttpExceptionFilter } from './common/http-exception.filter.js';
import { createInfrastructureDynamicModule } from './infra.module.js';
import { createLogger, type AppLogger } from './logging/logger.js';

export interface CreatedApi {
  app: INestApplication;
  env: ApiEnv;
  db: DatabaseClient;
  logger: AppLogger;
}

export async function createApiApp(
  env: ApiEnv,
  options?: NestApplicationOptions & {
    databaseClient?: DatabaseClient;
  },
): Promise<CreatedApi> {
  const logger = createLogger('api', env.LOG_LEVEL);
  const db =
    options?.databaseClient ??
    createDatabaseClient({
      connectionString: buildDatabaseUrl(env),
    });

  const infrastructure = createInfrastructureDynamicModule(env, db, logger);

  @Module({
    imports: [infrastructure, AppModule],
  })
  class BootstrapModule {}

  const app = await NestFactory.create<NestExpressApplication>(BootstrapModule, {
    ...options,
    logger: false,
    bodyParser: false,
  });

  app.set('trust proxy', 'loopback');
  configureHttp(app, env, logger);

  return { app, env, db, logger };
}

function configureHttp(app: NestExpressApplication, env: ApiEnv, logger: AppLogger): void {
  app.setGlobalPrefix('api/v1');
  app.use(correlationIdMiddleware);
  app.use(cookieParser());
  app.useBodyParser('raw', {
    limit: env.POST_MEDIA_MAX_BYTES,
    type: (req) => {
      const contentType = req.headers['content-type'];
      const path = (req.url ?? '').split('?')[0] ?? '';
      return (
        (path === '/api/v1/posts/media' ||
          path === '/api/v1/profile/avatar' ||
          path === '/api/v1/profile/cover' ||
          path === '/api/v1/stories/media' ||
          /^\/api\/v1\/ads\/[^/]+\/image$/.test(path) ||
          /^\/api\/v1\/manual-ads\/admin\/[^/]+\/image$/.test(path) ||
          /^\/api\/v1\/campaigns\/[^/]+\/image$/.test(path) ||
          /^\/api\/v1\/groups\/[^/]+\/(avatar|cover)$/.test(path) ||
          /^\/api\/v1\/organizations\/[^/]+\/(logo|cover|gallery)$/.test(path) ||
          /^\/api\/v1\/organizations\/[^/]+\/posts\/media$/.test(path) ||
          /^\/api\/v1\/organizations\/[^/]+\/menu-items\/[^/]+\/image$/.test(path) ||
          /^\/api\/v1\/admin\/badges\/[^/]+\/icon$/.test(path) ||
          /^\/api\/v1\/events\/[^/]+\/cover$/.test(path) ||
          /^\/api\/v1\/showcase\/items\/[^/]+\/images$/.test(path)) &&
        typeof contentType === 'string' &&
        ['image/jpeg', 'image/png', 'image/webp'].includes(contentType.toLowerCase())
      );
    },
  });
  app.useBodyParser('raw', {
    limit: env.ORGANIZATION_DOCUMENT_MAX_BYTES,
    type: (req) => {
      const contentType = req.headers['content-type'];
      return (
        /^\/api\/v1\/organizations\/[^/]+\/documents$/.test((req.url ?? '').split('?')[0] ?? '') &&
        typeof contentType === 'string' &&
        ['application/pdf', 'image/jpeg', 'image/png'].includes(contentType.toLowerCase())
      );
    },
  });
  app.useBodyParser('json', { limit: env.API_REQUEST_BODY_LIMIT });
  app.useBodyParser('urlencoded', {
    limit: env.API_REQUEST_BODY_LIMIT,
    extended: false,
  });
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (isBodyParserError(error)) {
      const status = error.type === 'entity.too.large' ? 413 : 400;
      res.status(status).json({
        code: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_REQUEST_BODY',
        message: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_REQUEST_BODY',
      });
      return;
    }
    next(error);
  });
  app.useGlobalFilters(new SafeHttpExceptionFilter());
  app.enableCors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  });
  app.enableShutdownHooks();
  app.use((req: Request, res: Response, next: NextFunction) => {
    const started = Date.now();
    res.on('finish', () => {
      logger.info({
        msg: 'request',
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - started,
        requestId: req.header('x-request-id'),
      });
    });
    next();
  });
}

function isBodyParserError(error: unknown): error is { type?: string; status?: number } {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { type?: string; status?: number };
  return (
    typeof candidate.type === 'string' &&
    (candidate.type.startsWith('entity.') ||
      candidate.type === 'encoding.unsupported' ||
      candidate.type === 'request.aborted')
  );
}
