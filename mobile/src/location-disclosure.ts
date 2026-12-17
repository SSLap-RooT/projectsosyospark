import { Alert, Platform } from 'react-native';
import * as Location from 'expo-location';
import type { MapConsent } from '@sosyospark/contracts';

export const locationTitle = 'Konum bilgilerinin kullanımı';
export const mapPurposes =
  'İzin verdiğinde harita açıkken mavi noktan ve mesafeler cihazında güncellenir. Bu işlem paylaşımı açmaz.\n\nSosyoSpark, Canlı Harita’da açtığın özelliklere göre konumunu toplar ve sunucusuna gönderir.\n\nArkadaş paylaşımı açıkken yaklaşık konumunu, hariç tuttukların dışında tüm arkadaşların görebilir.\n\nAnonim işletme sayımı için hassas konumun kullanılır. En az 10 dakika kalırsan tek kişi olsan bile tam sayıya dahil olursun. “İşletmede adımı göster” seçeneğini ayrıca onaylarsan, işletmeyle aynı il ve ilçedeki üyeler arkadaşın olmasalar da adını ve bulunduğun işletmeyi görebilir. Gizlediklerin ve engellenenler adını göremez.';
export const backgroundUse =
  '“Ekran kilitliyken de güncelle” seçeneğine ayrıca izin verirsen SosyoSpark bu özellikler için uygulama arka plandayken veya ekran kilitliyken de konum toplar.';
export const mapControl =
  'İki özellik de isteğe bağlıdır. Ayarlar → Canlı Harita ve konum paylaşımı bölümünde Hayalet modunu açarak ikisini de durdurabilirsin.';

export const periods = {
  off: 'Kapalı',
  hour: '1 saat',
  today: 'Bugün',
  always: 'Ben kapatana kadar',
};

export function trackingNotice(v: MapConsent, otherDevice: boolean) {
  const enabled = v.count || v.share !== 'off';
  return [
    mapPurposes,
    enabled && v.background
      ? 'SosyoSpark, seçtiğin özellikler için uygulama arka plandayken veya ekran kilitliyken de konum toplar.' +
        (Platform.OS === 'android'
          ? ' Android izin ekranı açılırsa “Her zaman izin ver” seçeneğini kullan.'
          : '')
      : backgroundUse,
    'Seçimlerin\nArkadaş paylaşımı · ' +
      periods[v.share] +
      '\nAnonim işletme sayımı · ' +
      (v.count ? 'Açık' : 'Kapalı') +
      '\nİşletmede adımı göster · ' +
      (v.count && v.showName ? 'Açık' : 'Kapalı') +
      '\nArka planda konum · ' +
      (enabled && v.background ? 'Açık' : 'Kapalı'),
    otherDevice ? 'Önceki cihazda paylaşım sona erer.' : '',
    'Hayalet moduyla paylaşımı ve sayımı durdurabilirsin.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

const foregroundPurpose = {
  discovery:
    'İl ve ilçeni bulmak için SosyoSpark konumunu bir kez alıp sunucusuna gönderir. İstersen il ve ilçeni elle seçebilirsin.',
  compass:
    'SosyoSpark, haritada yerini göstermek ve mesafeleri hesaplamak için konumunu harita açıkken günceller. Bu işlem konumunu SosyoSpark sunucusuna göndermez.',
  login:
    'Yakınındaki yerleri bulmak için uygulamayı kullanırken konum izni verebilirsin. Bu adımda konumun okunmaz.',
};

// Foreground requests never enable sharing, counting or a background task.
export async function requestForegroundUse(purpose: keyof typeof foregroundPurpose) {
  const status = await Location.getForegroundPermissionsAsync();
  if (!status.granted && !status.canAskAgain) return 'denied';
  if (status.granted && purpose !== 'discovery') return 'granted';
  const proceed = await new Promise<boolean>((resolve) => {
    Alert.alert(
      locationTitle,
      [
        foregroundPurpose[purpose],
        'Bu işlem konum paylaşımını veya anonim sayımı başlatmaz.',
        mapPurposes,
        backgroundUse,
      ].join('\n\n'),
      [
        { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Devam et', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
  if (!proceed) return 'cancelled';
  return status.granted || (await Location.requestForegroundPermissionsAsync()).granted
    ? 'granted'
    : 'denied';
}
