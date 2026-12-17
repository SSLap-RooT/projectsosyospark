import { AppState } from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import {
  gpsProgressSchema,
  type Event as SparkEvent,
  type GpsProgress,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { ApiError } from './api-client';

const key = 'sosyospark.attendance.v1';
type Active = {
  slug: string;
  session: string;
  revision: string;
  until: number;
  background: boolean;
  last: number;
};
export type GpsStatus = {
  slug: string;
  active: boolean;
  message: string;
  seconds: number;
  qr: boolean;
  verified?: boolean;
};
const listeners = new Set<(state: GpsStatus) => void>();
let state: GpsStatus = { slug: '', active: false, message: '', seconds: 0, qr: false };
function publish(next: GpsStatus) {
  state = next;
  for (const fn of listeners) fn(state);
}
export async function gpsGrant(): Promise<Active | null> {
  const value = await SecureStore.getItemAsync(key);
  return value ? JSON.parse(value) : null;
}
export function observeGps(fn: (s: GpsStatus) => void) {
  listeners.add(fn);
  fn(state);
  void gpsGrant()
    .then((grant) => {
      if (grant && grant.until > Date.now() && !state.active && listeners.has(fn))
        publish({
          slug: grant.slug,
          active: true,
          message: 'Konum ölçümü bekleniyor.',
          seconds: 0,
          qr: false,
        });
    })
    .catch(() => {});
  return () => {
    listeners.delete(fn);
  };
}
const path = (slug: string) => '/api/v1/events/' + encodeURIComponent(slug) + '/gps-attendance';
export async function stopGps(
  message = 'GPS doğrulaması durduruldu.',
  notify = true,
  verified = false,
) {
  const grant = await gpsGrant();
  if (!grant) return;
  await SecureStore.deleteItemAsync(key);
  publish({ slug: grant.slug, active: false, message, seconds: 0, qr: false, verified });
  if (notify)
    void api(path(grant.slug), {
      method: 'POST',
      body: { action: 'stop', revision: grant.revision },
    }).catch(() => {});
}
export async function enableGps(event: SparkEvent, session: string, background: boolean) {
  if (!event.gpsAttendance) throw new Error();
  const progress = await api(
    path(event.slug),
    { method: 'POST', body: { action: 'start', config: event.gpsAttendance, consent: true } },
    gpsProgressSchema.parse,
  );
  const grant: Active = {
    session,
    slug: event.slug,
    background,
    until: Date.parse(event.endsAt),
    revision: progress.revision,
    last: Date.now(),
  };
  await SecureStore.setItemAsync(key, JSON.stringify(grant), {
    keychainAccessible: background
      ? SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
      : SecureStore.WHEN_UNLOCKED,
  });
  publish({
    slug: event.slug,
    active: true,
    message: 'İlk konum ölçümü bekleniyor.',
    seconds: 0,
    qr: false,
  });
}
export function gpsMessage(p: GpsProgress) {
  switch (p.state) {
    case 'waiting':
      return (
        'Etkinlik alanındasın. Kalan süre yaklaşık ' +
        Math.ceil((600 - p.seconds) / 60) +
        ' dakika.'
      );
    case 'outside':
      return 'Alan dışındasın veya hızlı hareket ediyorsun. Süre sıfırlandı.';
    case 'accuracy':
      return 'GPS hassasiyeti yetersiz. Açık alanda tekrar dene. Süre sıfırlandı.';
    case 'stale':
      return 'Yeni GPS ölçümü bekleniyor. Süre sıfırlandı.';
    case 'qr':
      return 'Konum doğrulandı. Alandan ayrılmadan etkinlik QR kodunu okut.';
    case 'verified':
      return 'Etkinliğe katılımın doğrulandı.';
    default:
      return 'Konum ölçümü bekleniyor.';
  }
}
async function announce(message: string) {
  const notifications = await import('expo-notifications');
  if ((await notifications.getPermissionsAsync()).granted)
    await notifications.scheduleNotificationAsync({
      content: { title: 'SosyoSpark • Katılım', body: message },
      trigger: null,
    });
}
let busy = false;
let lastMeasurement: { revision: string; at: number } | undefined;
export function lastGpsAt(grant: Active) {
  return lastMeasurement?.revision === grant.revision ? lastMeasurement.at : grant.last;
}
export async function sampleGps(
  background: boolean,
  session: () => Promise<string | null>,
  fix?: Location.LocationObject,
) {
  if (busy) return;
  busy = true;
  try {
    const grant = await gpsGrant();
    if (!grant || grant.background !== background) return;
    if (
      Date.now() >= grant.until ||
      grant.session !== (await session()) ||
      !(await Location.getForegroundPermissionsAsync()).granted ||
      (background && !(await Location.getBackgroundPermissionsAsync()).granted)
    ) {
      await stopGps('Etkinlik süresi, oturum veya konum izni sona erdi.', false);
      return;
    }
    if (
      (lastMeasurement?.revision === grant.revision && Date.now() - lastGpsAt(grant) < 45000) ||
      (!background && AppState.currentState !== 'active')
    )
      return;
    try {
      const measurement =
        fix ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      if (
        (!background && AppState.currentState !== 'active') ||
        grant.until <= Date.now() ||
        grant.revision !== (await gpsGrant())?.revision ||
        grant.session !== (await session())
      )
        return;
      const { latitude, longitude, accuracy, speed } = measurement.coords;
      if (measurement.timestamp < grant.last) return;
      const result = await api(
        path(grant.slug),
        {
          method: 'POST',
          body: {
            action: 'sample',
            revision: grant.revision,
            at: Math.floor(measurement.timestamp),
            latitude,
            longitude,
            accuracy: accuracy ?? 20000,
            speed: speed ?? null,
            mocked: measurement.mocked === true,
          },
        },
        gpsProgressSchema.parse,
      );
      if (grant.revision !== (await gpsGrant())?.revision) return;
      const message = gpsMessage(result);
      if (result.state === 'verified') {
        await stopGps(message, false, true);
        void announce(message).catch(() => {});
        return;
      }
      if (result.state === 'qr' && !state.qr) void announce(message).catch(() => {});
      lastMeasurement = { revision: grant.revision, at: Date.now() };
      publish({
        slug: grant.slug,
        message,
        seconds: result.seconds,
        active: true,
        qr: result.state === 'qr',
      });
    } catch (error) {
      if (grant.revision !== (await gpsGrant())?.revision) return;
      if (error instanceof ApiError && [400, 401, 403, 404, 409, 422].includes(error.status)) {
        await stopGps(
          error.status === 422
            ? 'Cihaz sahte konum bildirdi. GPS doğrulaması durduruldu.'
            : 'GPS oturumu sona erdi. Etkinliği yenileyip katılım durumunu kontrol et.',
          false,
        );
      } else
        publish({
          slug: grant.slug,
          message: 'Konum veya ağ bağlantısı bekleniyor. Uzun kesintilerde süre sıfırlanır.',
          seconds: 0,
          qr: false,
          active: true,
        });
    }
  } finally {
    busy = false;
  }
}
