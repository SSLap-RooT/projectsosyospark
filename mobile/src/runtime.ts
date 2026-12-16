import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { createApiClient, type StoredSession } from './api-client';

const SESSION_KEY = 'sosyospark.session';
const INSTALLATION_KEY = 'sosyospark.installation';
export const API_ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'https://sosyospark.com';
let expired: () => void = () => {};
export const onSessionExpired = (listener: () => void) => {
  expired = listener;
};
export async function getSession(): Promise<StoredSession | null> {
  const value = await SecureStore.getItemAsync(SESSION_KEY);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<StoredSession> | null;
    if (
      !parsed ||
      typeof parsed.token !== 'string' ||
      !parsed.token ||
      typeof parsed.cookieName !== 'string'
    ) {
      await clearSession();
      return null;
    }
    return parsed as StoredSession;
  } catch {
    await clearSession();
    return null;
  }
}
export async function saveSession(session: StoredSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}
export async function allowLockedMapUpdates(enabled: boolean) {
  const session = await getSession();
  if (session)
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), {
      keychainAccessible: enabled
        ? SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
        : SecureStore.WHEN_UNLOCKED,
    });
}
let onClear: () => Promise<void> = async () => {};
export const onMapSessionEnd = (callback: () => Promise<void>) => {
  onClear = callback;
};
export async function clearSession(): Promise<void> {
  await onClear().catch(() => {});
  await SecureStore.deleteItemAsync(SESSION_KEY);
}
export async function installationId(): Promise<string> {
  let value = await SecureStore.getItemAsync(INSTALLATION_KEY);
  if (!value) {
    value = Crypto.randomUUID();
    await SecureStore.setItemAsync(INSTALLATION_KEY, value);
  }
  return value;
}
export const expireFailedSession = async (failed: StoredSession) => {
  const current = await getSession();
  if (current?.token === failed.token) {
    await clearSession();
    expired();
  }
};
export const api = createApiClient({
  origin: API_ORIGIN,
  getSession,
  onUnauthorized: expireFailedSession,
});
