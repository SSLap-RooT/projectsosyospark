import React, { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import type { Event as SparkEvent } from '@sosyospark/contracts';
import { Button, Card, Txt, useTheme, useAction } from './ui';
import { observeGps, type GpsStatus } from './event-tracking';

export function EventGpsCard({
  event,
  refresh,
  scan,
}: {
  event: SparkEvent;
  refresh: () => void;
  scan?: () => void;
}) {
  const { busy, run } = useAction();
  const c = useTheme();
  const [now, tick] = useState(Date.now);
  const [status, set] = useState<GpsStatus>();
  useEffect(() => {
    const unsubscribe = observeGps(set);
    const timer = setInterval(() => tick(Date.now()), 15000);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);
  const gps = event.gpsAttendance;
  const mine = status?.slug === event.slug ? status : null;
  const verified =
    !!event.viewerAttendance?.verifiedAt || event.viewerParticipation?.status === 'checked_in';
  const open =
    event.status === 'published' &&
    now >= Date.parse(event.startsAt) - 900000 &&
    now < Date.parse(event.endsAt);
  const [refreshed, mark] = useState(false);
  useEffect(() => {
    if (mine?.verified && !verified && !refreshed) {
      mark(true);
      refresh();
    }
  }, [mine, refresh, verified, refreshed]);
  if (
    !gps ||
    Platform.OS !== 'android' ||
    verified ||
    event.viewerParticipation?.status !== 'confirmed'
  )
    return null;
  function confirm() {
    const start = (background: boolean) =>
      void run(async () => {
        const { startEventTracking } = await import('./map-tracking');
        await startEventTracking(event, background);
      });
    Alert.alert(
      'Etkinlik için konum kullanımı',
      'SosyoSpark, katılımını doğrulamak için hassas konumunu yaklaşık dakikada bir toplar ve sunucusuna gönderir. Koordinatların saklanmaz ve düzenleyene gösterilmez. Doğrulanmış katılımın kaydedilir. Bu izin Canlı Harita paylaşımından bağımsızdır.\n\n“Arka planda da” seçilirse uygulama arka plandayken veya ekran kilitliyken de konum toplanır. Android isterse “Her zaman izin ver” seçeneğini kullan. “Uygulama açıkken” seçersen SosyoSpark’ı ekranda açık tut.\n\nEtkinlik sayfasından istediğin an durdurabilirsin. Doğrulamada veya etkinlik bitince ölçüm sona erer.' +
        (status?.active ? ' Başlatırsan önceki etkinlik için ölçüm durur.' : ''),
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Uygulama açıkken', onPress: () => start(false) },
        { text: 'Arka planda da', onPress: () => start(true) },
      ],
    );
  }
  return (
    <Card>
      <Txt large>
        {gps.mode === 'gps_qr' ? 'GPS ve etkinlik QR kodu' : 'GPS ile otomatik katılım'}
      </Txt>
      <Txt>
        {gps.radius} metre içinde 10 dakika kal. Hassasiyet en fazla 30 metre olmalı.{' '}
        {gps.mode === 'gps_qr'
          ? 'Alanın içindeyken düzenleyenin QR kodunu okut ve katılımını onayla.'
          : 'GPS kullanmak istemiyorsan etkinlik kodu veya düzenleyen onayını kullanabilirsin.'}
      </Txt>
      {mine?.message ? <Txt>{mine.message}</Txt> : null}
      {mine?.active ? (
        <>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Etkinlik alanında geçen süre"
            accessibilityValue={{ min: 0, max: 600, now: mine.seconds }}
            style={{ height: 9, backgroundColor: c.border, borderRadius: 9, overflow: 'hidden' }}
          >
            <View style={{ width: `${mine.seconds / 6}%`, height: 9, backgroundColor: c.accent }} />
          </View>
          {mine.qr && scan ? <Button title="QR kodunu okut" onPress={scan} /> : null}
          <Button
            secondary
            title="GPS doğrulamasını durdur"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const { stopEventTracking } = await import('./map-tracking');
                await stopEventTracking();
              })
            }
          />
        </>
      ) : open && Date.parse(event.endsAt) - now <= 600000 ? (
        <Txt muted>
          Etkinliğin bitmesine 10 dakika veya daha az kaldı. Yeni bir GPS doğrulaması için yeterli
          süre yok.
        </Txt>
      ) : open ? (
        <Button title="GPS doğrulamasını başlat" disabled={busy} onPress={confirm} />
      ) : (
        <Txt muted>
          GPS doğrulaması başlangıçtan 15 dakika önce açılır ve etkinlik bitiminde kapanır.
        </Txt>
      )}
    </Card>
  );
}
