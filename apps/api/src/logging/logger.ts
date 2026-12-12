import pino from 'pino';

const SECRET_KEYS = [
  'password',
  'secret',
  'authorization',
  'cookie',
  'token',
  'apiKey',
  'DATABASE_URL',
  'REDIS_URL',
  'POSTGRES_PASSWORD',
  'REDIS_PASSWORD',
  'MINIO_SECRET_KEY',
  'MINIO_ACCESS_KEY',
  'IYZICO_API_KEY',
  'identityNumber',
  'gsmNumber',
  'registrationAddress',
];

function redactPath(path: string[]): boolean {
  return path.some((segment) =>
    SECRET_KEYS.some((key) => segment.toLowerCase().includes(key.toLowerCase())),
  );
}

export function createLogger(service: string, level = 'info') {
  return pino({
    name: service,
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.body.apiKey',
        'req.body.purchaseToken',
        '*.purchaseToken',
        '*.token_ciphertext',
        'password',
        'secret',
        '*.password',
        '*.secret',
        '*.apiKey',
        'DATABASE_URL',
        'REDIS_URL',
        'POSTGRES_PASSWORD',
        'REDIS_PASSWORD',
        'MINIO_SECRET_KEY',
        'IYZICO_API_KEY',
        'identityNumber',
        'gsmNumber',
        'registrationAddress',
        '*.identityNumber',
        '*.gsmNumber',
        '*.registrationAddress',
      ],
      censor: '[REDACTED]',
    },
    serializers: {
      err: pino.stdSerializers.err,
    },
    formatters: {
      log(object) {
        const clone: Record<string, unknown> = { ...object };
        for (const key of Object.keys(clone)) {
          if (redactPath([key])) {
            clone[key] = '[REDACTED]';
          }
        }
        return clone;
      },
    },
  });
}

export type AppLogger = ReturnType<typeof createLogger>;
