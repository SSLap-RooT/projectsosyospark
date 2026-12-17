import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Tasks from 'expo-task-manager';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { type MapConsent, type MapSettings, mapSettingsSchema } from '@sosyospark/contracts';
import { allowLockedMapUpdates, api, getSession, onMapSessionEnd } from './runtime';
import { ApiError } from './api-client';

const key = 'sosyospark.live.location.v1';
const task = 'sosyospark-map';
type Grant = {
  revision: string;
  session: string;
  count: boolean;
  background: boolean;
  until: number | null;
};
async function binding() {
  const session = await getSession();
  return session
    ? Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, session.token)
    : null;
}
async function current(): Promise<Grant | null> {
  const value = await SecureStore.getItemAsync(key);
  return value ? JSON.parse(value) : null;
}
export async function stopTracking() {
  await SecureStore.deleteItemAsync(key);
  if (await Location.hasStartedLocationUpdatesAsync(task))
    await Location.stopLocationUpdatesAsync(task);
}
onMapSessionEnd(stopTracking);
let last = 0;
let busy = false;
async function send(background: boolean, location?: Location.LocationObject) {
  if (busy) return;
  busy = true;
  try {
    const grant = await current();
    if (!grant) {
      if (background) await stopTracking();
      return;
    }
    if (grant.background !== background) return;
    if (
      (grant.until && grant.until <= Date.now()) ||
      grant.session !== (await binding()) ||
      !(await Location.getForegroundPermissionsAsync()).granted ||
      (background && !(await Location.getBackgroundPermissionsAsync()).granted)
    ) {
      await stopTracking();
      return;
    }
    if (Date.now() - last < 45000) return;
    if (!background && AppState.currentState !== 'active') return;
    const fix =
      location ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
    if (
      (!background && AppState.currentState !== 'active') ||
      grant.revision !== (await current())?.revision ||
      grant.session !== (await binding())
    )
      return;
    last = Date.now();
    const { latitude, longitude, accuracy, speed } = fix.coords;
    const result = await api<{ active: boolean }>('/api/v1/mobile/map/sample', {
      method: 'POST',
      body: {
        revision: grant.revision,
        latitude: grant.count ? latitude : Math.round(latitude * 200) / 200,
        longitude: grant.count ? longitude : Math.round(longitude * 200) / 200,
        accuracy: accuracy ?? 20000,
        speed: grant.count ? (speed ?? null) : null,
        at: Math.floor(fix.timestamp),
        mocked: fix.mocked === true,
      },
    });
    if (result.active !== true && grant.revision === (await current())?.revision)
      await stopTracking();
  } catch (error) {
    if (error instanceof ApiError && [401, 403, 404].includes(error.status))
      await stopTracking().catch(() => {});
    // No offline queue or location logs. Presence expires server-side.
  } finally {
    busy = false;
  }
}
Tasks.defineTask<{ locations: Location.LocationObject[] }>(task, async ({ data, error }) => {
  const fix = data?.locations?.[data.locations.length - 1];
  if (!error && fix) await send(true, fix);
});
let timer: ReturnType<typeof setInterval> | undefined;
function resume() {
  if (timer) clearInterval(timer);
  if (AppState.currentState === 'active') {
    void send(false);
    timer = setInterval(() => void send(false), 60000);
  }
}
AppState.addEventListener('change', resume);
resume();

export async function permission(background: boolean) {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return false;
  return !background || (await Location.requestBackgroundPermissionsAsync()).granted;
}
export async function updateTracking(v: MapConsent): Promise<MapSettings> {
  await stopTracking();
  const session = await binding();
  const post = (body: MapConsent) =>
    api('/api/v1/mobile/map/settings', { method: 'POST', body }, mapSettingsSchema.parse);
  const p = await post(v);
  try {
    if (!session || session !== (await binding())) throw new Error('session');
    if (Platform.OS === 'ios') await allowLockedMapUpdates(p.background);
    if (p.revision) {
      const grant: Grant = {
        revision: p.revision,
        session,
        count: p.count,
        background: p.background,
        until: p.count ? null : p.shareUntil,
      };
      await SecureStore.setItemAsync(key, JSON.stringify(grant), {
        keychainAccessible: p.background
          ? SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
          : SecureStore.WHEN_UNLOCKED,
      });
      last = 0;
      if (p.background) {
        await Location.startLocationUpdatesAsync(task, {
          accuracy: Location.Accuracy.High,
          distanceInterval: 0,
          timeInterval: 60000,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'SosyoSpark • Canlı Harita',
            notificationBody:
              'Konum kullanılıyor. Canlı Harita ayarlarından Hayalet modunu açabilirsin.',
            notificationColor: '#50B5FF',
            killServiceOnDestroy: true,
          },
        });
      } else void send(false);
    }
    return p;
  } catch (error) {
    await stopTracking().catch(() => {});
    if (session && session === (await binding()))
      await post({
        ...v,
        share: 'off',
        showName: false,
        count: false,
        background: false,
        available: null,
      }).catch(() => {});
    throw error;
  }
}
