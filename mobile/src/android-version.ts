import { androidVersionCheckSchema, androidVersionCodeSchema } from '@sosyospark/contracts';
import { createApiClient } from './api-client';

export async function checkAndroidVersion(installed: unknown, signal: AbortSignal) {
  const versionCode = androidVersionCodeSchema.parse(installed);
  const request = createApiClient({
    origin: process.env.EXPO_PUBLIC_API_ORIGIN ?? 'https://sosyospark.com',
    getSession: async () => null,
    onUnauthorized: async () => {},
  });
  const result = await request(
    '/api/v1/mobile/android-version?versionCode=' + versionCode,
    { signal, timeoutMs: 10_000 },
    (value) => androidVersionCheckSchema.parse(value),
  );
  const belowMinimum = versionCode < result.minimumVersionCode;
  if (result.versionCode !== versionCode || result.updateRequired !== belowMinimum)
    throw new Error('Inconsistent Android version response');
  return result.updateRequired ? 'required' : 'current';
}
