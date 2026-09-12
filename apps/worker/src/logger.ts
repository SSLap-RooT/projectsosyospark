import pino from 'pino';

export function createWorkerLogger(level = 'info') {
  return pino({
    name: 'worker',
    level,
    redact: {
      paths: ['password', 'secret', '*.password', '*.secret', 'REDIS_URL', 'REDIS_PASSWORD'],
      censor: '[REDACTED]',
    },
  });
}

export type WorkerLogger = ReturnType<typeof createWorkerLogger>;
