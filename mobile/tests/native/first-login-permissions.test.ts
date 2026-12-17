import { requestFirstLoginPermissions } from '../../src/first-login-permissions';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as Store from 'expo-secure-store';
import { Alert, Platform } from 'react-native';
beforeAll(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterAll(() => {
  jest.restoreAllMocks();
});
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: jest.fn(async () => {}),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
const values = new Map<string, string>();
beforeEach(() => {
  jest.clearAllMocks();
  values.clear();
  jest.mocked(Store.getItemAsync).mockImplementation(async (key) => values.get(key) ?? null);
  jest.mocked(Store.setItemAsync).mockImplementation(async (key, value) => {
    values.set(key, value);
  });
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ granted: false, canAskAgain: true } as never);
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ granted: false, canAskAgain: true } as never);
});
it('asks notification then foreground location once, including when permission is denied', async () => {
  const order: string[] = [];
  jest.spyOn(Alert, 'alert').mockImplementation((_title, body, actions) => {
    expect(body).toContain('uygulama arka plandayken');
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    order.push('disclosure');
    actions?.find((b) => b.text === 'Devam et')?.onPress?.();
  });
  jest.mocked(Notifications.requestPermissionsAsync).mockImplementation(async () => {
    order.push('notification');
    return {} as never;
  });
  jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(async () => {
    order.push('location');
    return {} as never;
  });
  await Promise.all([requestFirstLoginPermissions(), requestFirstLoginPermissions()]);
  await requestFirstLoginPermissions();
  expect(order).toEqual(['notification', 'disclosure', 'location']);
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('activity', {
    name: 'Arkadaşlık, duyuru ve etkinlikler',
    importance: Notifications.AndroidImportance.HIGH,
  });
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});
it('does not re-prompt a permanently denied permission and continues when notifications fail', async () => {
  jest.mocked(Notifications.getPermissionsAsync).mockRejectedValueOnce(new Error('native failure'));
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
  await requestFirstLoginPermissions();
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(values.get('sosyospark.permissions.location.v1')).toBe('done');
});
