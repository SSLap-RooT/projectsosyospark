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
import { isOrganizationDocumentPath, isUploadPath, requestPath } from './posts/upload-security.js';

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
    // The parser must admit the largest supported upload. Each surface applies
    // its own tighter limit after authentication and format auditing.
    limit: Math.max(env.POST_MEDIA_MAX_BYTES, env.POST_VIDEO_MAX_BYTES, env.STORY_VIDEO_MAX_BYTES),
    type: (req) => {
      const path = requestPath(req);
      // Parse every upload attempt as bytes. MIME validation belongs to the
      // authenticated interceptor so forbidden attempts can be attributed and audited.
      return isUploadPath(path) && !isOrganizationDocumentPath(path);
    },
  });
  app.useBodyParser('raw', {
    limit: env.ORGANIZATION_DOCUMENT_MAX_BYTES,
    type: (req) => {
      return isOrganizationDocumentPath(requestPath(req));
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
