import type { ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const firebase = resolve(process.env.SOSYO_GOOGLE_SERVICES_FILE ?? './google-services.json');
const version = process.env.SOSYO_APP_VERSION ?? '0.1.0';
const versionCode = Number(process.env.SOSYO_ANDROID_VERSION_CODE ?? '1');
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid Android release version');
if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 2100000000)
  throw new Error('Invalid Android version code');
const config: ExpoConfig = {
  name: 'SosyoSpark',
  slug: 'sosyospark',
  icon: './assets/icon.png',
  version,
  scheme: 'sosyospark',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'com.sosyospark.app',
    adaptiveIcon: {
      foregroundImage: './assets/android-foreground.png',
      monochromeImage: './assets/android-monochrome.png',
      backgroundColor: '#06195B',
    },
    versionCode,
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
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  ios: { bundleIdentifier: 'com.sosyospark.app', supportsTablet: true },
  plugins: [
    '@maplibre/maplibre-react-native',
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
    [
      'expo-notifications',
      {
        icon: './assets/notification.png',
        largeIcon: './assets/icon.png',
        color: '#50B5FF',
        defaultChannel: 'activity',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Yakınındaki yerleri bul ve seçersen arkadaşlarına yaklaşık konumunu göster veya anonim yoğunluğa katıl.',
        locationAlwaysAndWhenInUsePermission:
          'SosyoSpark, izin verdiğin özellikler için arka planda da konum toplar. Arkadaş paylaşımı yaklaşık konumunu, anonim işletme sayımı hassas konumunu kullanır.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    ['expo-secure-store', { configureAndroidBackup: true }],
    [
      'expo-image-picker',
      {
        photosPermission: 'Paylaşmak istediğin fotoğrafı seç.',
        cameraPermission: 'Bilet ve etkinlik QR kodlarını taramak için kameranı kullan.',
        microphonePermission: false,
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: 'Bilet ve etkinlik QR kodlarını taramak için kameranı kullan.',
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    './plugins/with-upload-signing.cjs',
    './plugins/with-launch-icon.cjs',
    ['./plugins/with-optional-camera.cjs', { cameraEnabled: true }],
  ],
  extra: { apiOrigin: process.env.EXPO_PUBLIC_API_ORIGIN ?? 'https://sosyospark.com' },
};
export default config;
