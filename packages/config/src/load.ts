import { type ZodTypeAny, type z } from 'zod';

export class EnvValidationError extends Error {
  readonly issues: string[];

  constructor(scope: string, issues: string[]) {
    super(`Invalid ${scope} environment: ${issues.join('; ')}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(root)';
    return `${path}: ${issue.message}`;
  });
}

export function loadEnv<TSchema extends ZodTypeAny>(
  schema: TSchema,
  scope: string,
  source: NodeJS.ProcessEnv = process.env,
): z.infer<TSchema> {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(scope, formatIssues(result.error));
  }
  return result.data;
}

export function buildDatabaseUrl(env: {
  POSTGRES_HOST: string;
  POSTGRES_PORT: number;
  POSTGRES_DB: string;
  POSTGRES_USER: string;
  POSTGRES_PASSWORD: string;
  DATABASE_URL?: string | undefined;
}): string {
  if (env.DATABASE_URL) {
    return env.DATABASE_URL;
  }
  const user = encodeURIComponent(env.POSTGRES_USER);
  const password = encodeURIComponent(env.POSTGRES_PASSWORD);
  return `postgresql://${user}:${password}@${env.POSTGRES_HOST}:${env.POSTGRES_PORT}/${env.POSTGRES_DB}`;
}

export function buildRedisUrl(env: {
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD: string;
  REDIS_URL?: string | undefined;
}): string {
  if (env.REDIS_URL) {
    return env.REDIS_URL;
  }
  const password = encodeURIComponent(env.REDIS_PASSWORD);
  return `redis://:${password}@${env.REDIS_HOST}:${env.REDIS_PORT}`;
}
