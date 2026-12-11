import type { ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const firebase = resolve(process.env.SOSYO_GOOGLE_SERVICES_FILE ?? './google-services.json');
const config: ExpoConfig = {
  name: 'SosyoSpark',
  slug: 'sosyospark',
  version: '0.1.0',
  scheme: 'sosyospark',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'com.sosyospark.app',
    versionCode: 1,
    allowBackup: false,
    softwareKeyboardLayoutMode: 'resize',
    ...(existsSync(firebase) ? { googleServicesFile: firebase } : {}),
    permissions: ['android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS'],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.READ_CONTACTS',
      'android.permission.READ_PHONE_STATE',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  ios: { bundleIdentifier: 'com.sosyospark.app', supportsTablet: true },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          compileSdkVersion: 37,
          targetSdkVersion: 37,
          usesCleartextTraffic: false,
        },
      },
    ],
    'expo-system-ui',
    ['expo-notifications', { color: '#50B5FF', defaultChannel: 'activity' }],
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'Yakınındaki etkinlikler için şehir ve ilçeni belirle.',
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    ['expo-secure-store', { configureAndroidBackup: true }],
    [
      'expo-image-picker',
      {
        photosPermission: 'Paylaşmak istediğin fotoğrafı seç.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    './plugins/with-upload-signing.cjs',
  ],
  extra: { apiOrigin: process.env.EXPO_PUBLIC_API_ORIGIN ?? 'https://sosyospark.com' },
};
export default config;
