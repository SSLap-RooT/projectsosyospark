import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { registerPush } from '../../src/notifications';

jest.mock('../../src/runtime', () => ({
  api: jest.fn(async () => ({ push: true })),
  installationId: jest.fn(async () => 'test-installation'),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => {}),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getDevicePushTokenAsync: jest.fn(async () => ({ data: 'test-device' })),
}));

afterEach(() => jest.restoreAllMocks());

it('keeps Android channel sounds under system control on initial registration and resume', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const channel = jest.mocked(Notifications.setNotificationChannelAsync);
  for (const ask of [true, false]) {
    channel.mockClear();
    expect(await registerPush(ask)).toBe(true);
    expect(channel.mock.calls).toEqual([
      ['messages', { name: 'Mesajlar', importance: Notifications.AndroidImportance.HIGH }],
      [
        'activity',
        {
          name: 'Arkadaşlık, duyuru ve etkinlikler',
          importance: Notifications.AndroidImportance.HIGH,
        },
      ],
    ]);
  }
});
