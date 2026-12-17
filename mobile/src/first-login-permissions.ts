import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { requestForegroundUse } from './location-disclosure';
import * as SecureStore from 'expo-secure-store';

let pending: Promise<void> | null = null;
/** Sequential, once per installation; denial leaves the app usable and never reads GPS. */
export function requestFirstLoginPermissions() {
  if (pending) return pending;
  pending = (async () => {
    const once = async (key: string, ask: () => Promise<void>) => {
      try {
        if ((await SecureStore.getItemAsync(key)) === 'done') return;
        await ask();
        await SecureStore.setItemAsync(key, 'done');
      } catch {
        /* A transient native failure may be retried on the next login. */
      }
    };
    await once('sosyospark.permissions.notifications.v1', async () => {
      if (Platform.OS !== 'android') return;
      await Notifications.setNotificationChannelAsync('activity', {
        name: 'Arkadaşlık, duyuru ve etkinlikler',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
      });
      const permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain)
        await Notifications.requestPermissionsAsync();
    });
    await once('sosyospark.permissions.location.v1', async () => {
      await requestForegroundUse('login');
    });
  })().finally(() => {
    pending = null;
  });
  return pending;
}
