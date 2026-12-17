import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { api, installationId } from './runtime';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerPush(askPermission = false): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const capabilities = await api<{ push: boolean }>('/api/v1/mobile/capabilities');
  if (!capabilities.push) return false;
  // Expo treats channel sound strings as resource names. Omit sound for Android's default.
  await Notifications.setNotificationChannelAsync('messages', {
    name: 'Mesajlar',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync('activity', {
    name: 'Arkadaşlık, duyuru ve etkinlikler',
    importance: Notifications.AndroidImportance.HIGH,
  });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && askPermission && permission.canAskAgain)
    permission = await Notifications.requestPermissionsAsync();
  const id = await installationId();
  if (!permission.granted) {
    await api('/api/v1/mobile/devices', { method: 'DELETE', body: { installationId: id } });
    return false;
  }
  const token = await Notifications.getDevicePushTokenAsync();
  // Native FCM token; no Expo Push Service, EAS account, or hosted relay.
  await api('/api/v1/mobile/devices', {
    method: 'POST',
    body: { installationId: id, platform: 'android', token: String(token.data), enabled: true },
  });
  return true;
}

export async function unregisterPush(): Promise<void> {
  await api('/api/v1/mobile/devices', {
    method: 'DELETE',
    body: { installationId: await installationId() },
  });
}
