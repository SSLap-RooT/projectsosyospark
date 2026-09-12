import { loadApiEnv } from '@sosyospark/config';
import { createApiApp } from './create-app.js';

async function bootstrap(): Promise<void> {
  const env = loadApiEnv();
  const { app, logger, db } = await createApiApp(env);

  const shutdown = async (signal: string) => {
    logger.info({ msg: 'shutdown_started', signal });
    await app.close();
    await db.close();
    logger.info({ msg: 'shutdown_complete' });
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen(env.API_PORT, env.API_HOST);
  logger.info({
    msg: 'api_listening',
    host: env.API_HOST,
    port: env.API_PORT,
    env: env.NODE_ENV,
  });
}

bootstrap().catch((error: unknown) => {
  console.error('API failed to start');
  if (error instanceof Error) {
    console.error(error.message);
  }
  process.exit(1);
});
