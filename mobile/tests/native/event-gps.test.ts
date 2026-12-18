import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { api } from '../../src/runtime';
import {
  enableGps,
  gpsGrant,
  sampleGps,
  stopGps,
  observeGps,
  type GpsStatus,
} from '../../src/event-tracking';
import { gpsInputs, type Event } from '@sosyospark/contracts';

jest.mock('../../src/runtime', () => ({ api: jest.fn() }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const gps = gpsInputs('gps', '40.651099552001, 35.81629872977837', '100')!;
const revision = 'c2eaedf5-a8c5-4bf1-b75a-45547a3e15ca';
const event = {
  slug: 'festival',
  gpsAttendance: gps,
  endsAt: new Date(Date.now() + 3600000).toISOString(),
} as Event;
const location = () =>
  ({
    timestamp: Date.now() + 1,
    coords: { latitude: gps.latitude, longitude: gps.longitude, accuracy: 12, speed: 0 },
    mocked: false,
  }) as Location.LocationObject;
beforeEach(() => {
  jest.clearAllMocks();
  let stored: string | null = null;
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async () => stored);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (_key, v) => {
    stored = v;
  });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async () => {
    stored = null;
  });
  jest.mocked(api).mockReset().mockResolvedValueOnce({ state: 'started', revision, seconds: 0 });
});
test('validates the venue without enabling GPS for existing methods', () => {
  expect(gps.radius).toBe(100);
  expect(gpsInputs('event_code', '', '')).toBeNull();
  expect(() => gpsInputs('gps_qr', 'invalid', '50')).toThrow();
  expect(() => gpsInputs('gps', '40, 37', '500')).toThrow();
});
test('foreground consent cannot run behind the lock screen or under another session', async () => {
  await enableGps(event, 'a', false);
  await sampleGps(true, async () => 'a', location());
  expect(api).toHaveBeenCalledTimes(1);
  await sampleGps(false, async () => 'b', location());
  expect(await gpsGrant()).toBeNull();
  expect(api).toHaveBeenCalledTimes(1);
});
test('only sends to event verification and drops local state after verification', async () => {
  const statuses: GpsStatus[] = [];
  const off = observeGps((v) => statuses.push(v));
  await enableGps(event, 'a', true);
  jest.mocked(api).mockResolvedValueOnce({ state: 'verified', revision, seconds: 600 });
  await sampleGps(true, async () => 'a', location());
  expect(await gpsGrant()).toBeNull();
  expect(statuses[statuses.length - 1]?.verified).toBe(true);
  expect(JSON.stringify(jest.mocked(SecureStore.setItemAsync).mock.calls)).not.toContain(
    'latitude',
  );
  expect(
    jest.mocked(api).mock.calls.every(([url]) => url === '/api/v1/events/festival/gps-attendance'),
  ).toBe(true);
  off();
});
test('stopping discards the local grant even with no further GPS fixes', async () => {
  await enableGps(event, 'a', true);
  jest.mocked(api).mockResolvedValueOnce({ state: 'stopped', revision, seconds: 0 });
  await stopGps();
  await sampleGps(true, async () => 'a', location());
  expect(await gpsGrant()).toBeNull();
  expect(jest.mocked(api).mock.calls[1]?.[1]?.body).toEqual({ action: 'stop', revision });
});
