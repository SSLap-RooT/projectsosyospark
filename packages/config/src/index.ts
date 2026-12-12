export {
  apiEnvSchema,
  authEnvSchema,
  commonEnvSchema,
  databaseEnvSchema,
  mailEnvSchema,
  nodeEnvSchema,
  objectStorageEnvSchema,
  redisEnvSchema,
  webEnvSchema,
  workerEnvSchema,
  type ApiEnv,
  type AuthEnv,
  type CommonEnv,
  type DatabaseEnv,
  type MailEnv,
  type ObjectStorageEnv,
  type RedisEnv,
  type WebEnv,
  type WorkerEnv,
} from './schemas.js';

export { buildDatabaseUrl, buildRedisUrl, EnvValidationError, loadEnv } from './load.js';
export { loadMobileEnv, mobileEnvSchema, type MobileEnv } from './mobile.js';

import {
  apiEnvSchema,
  commonEnvSchema,
  databaseEnvSchema,
  mailEnvSchema,
  objectStorageEnvSchema,
  redisEnvSchema,
  webEnvSchema,
  workerEnvSchema,
} from './schemas.js';
import { loadEnv } from './load.js';

export function loadCommonEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(commonEnvSchema, 'common', source);
}

export function loadWebEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(webEnvSchema, 'web', source);
}

export function loadApiEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(apiEnvSchema, 'api', source);
}

export function loadWorkerEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(workerEnvSchema, 'worker', source);
}

export function loadDatabaseEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(databaseEnvSchema, 'database', source);
}

export function loadRedisEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(redisEnvSchema, 'redis', source);
}

export function loadObjectStorageEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(objectStorageEnvSchema, 'object-storage', source);
}

export function loadMailEnv(source?: NodeJS.ProcessEnv) {
  return loadEnv(mailEnvSchema, 'mail', source);
}
export { loadPlayStoreEnv, playStoreEnvSchema, type PlayStoreEnv } from './play-store.js';
