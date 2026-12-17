import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { mapIconLabels, type MapPlace, type MapPoint } from '@sosyospark/contracts';
import type { CameraRef, LngLat } from '@maplibre/maplibre-react-native';
import { IconMapPin, IconCalendar, IconUsers } from './icons';
import { Avatar } from './remote-media';
import { Txt, useTheme, useThemeControl } from './ui';
export type Dot = {
  id: string;
  point: MapPoint;
  label: string;
  kind: 'place' | 'friend' | 'event' | 'me';
  badge?: string;
  icon?: MapPlace['icon'];
  avatar?: string | null;
};
const coords = (p: MapPoint): LngLat => [p.longitude, p.latitude];
function groupPins(dots: Dot[], zoom: number) {
  const groups = new Map<string, Dot[]>();
  const width = (360 * 48) / (512 * 2 ** zoom);
  for (const d of dots) {
    // Never associate a friend with a business cluster.
    const key =
      d.kind +
      ':' +
      Math.floor(d.point.longitude / width) +
      ':' +
      Math.floor(d.point.latitude / (width * 0.78));
    const group = groups.get(key);
    if (group) group.push(d);
    else groups.set(key, [d]);
  }
  return [...groups.values()];
}
export function Canvas({
  center,
  dots,
  focus,
  select,
  pick,
  zoom = 13,
}: {
  center: MapPoint | null;
  dots: Dot[];
  focus?: MapPoint | null;
  select?: (ids: string[]) => void;
  pick?: (p: MapPoint) => void;
  zoom?: number;
}) {
  const libre =
    require('@maplibre/maplibre-react-native') as typeof import('@maplibre/maplibre-react-native');
  const c = useTheme(),
    { dark } = useThemeControl();
  const camera = useRef<CameraRef>(null);
  const initial = useRef({
    center: coords(center ?? { latitude: 39, longitude: 35 }),
    zoom: center ? zoom : 5,
  });
  const [scale, setScale] = useState(initial.current.zoom),
    [failed, setFailed] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready && focus) camera.current?.easeTo({ center: coords(focus), zoom: 15, duration: 450 });
  }, [focus, ready]);
  return (
    <View style={{ flex: 1, minHeight: 110 }}>
      <libre.Map
        style={{ flex: 1 }}
        androidView="texture"
        logo={false}
        mapStyle={'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'liberty')}
        onRegionDidChange={(e) => setScale(e.nativeEvent.zoom)}
        onDidFinishLoadingMap={() => {
          setReady(true);
          setFailed(false);
        }}
        onDidFailLoadingMap={() => setFailed(true)}
        onPress={(e) => {
          const [longitude, latitude] = e.nativeEvent.lngLat;
          pick?.({ longitude, latitude });
        }}
      >
        <libre.Camera ref={camera} initialViewState={initial.current} />
        {groupPins(dots, scale).map((group) => {
          const d = group[0],
            friend = d.kind === 'friend',
            cluster = group.length > 1;
          const Icon = friend ? IconUsers : d.kind === 'event' ? IconCalendar : IconMapPin;
          const color = friend ? c.link : c.onAccent;
          return (
            <libre.Marker
              key={d.id}
              anchor={d.kind === 'me' ? 'center' : 'bottom'}
              lngLat={coords(d.point)}
              onPress={() => {
                if (cluster && scale < 16)
                  camera.current?.easeTo({
                    center: coords(d.point),
                    zoom: scale + 2,
                    duration: 350,
                  });
                else select?.(group.map((row) => row.id));
              }}
            >
              <View
                accessible
                accessibilityLabel={cluster ? group.length + ' işaret' : d.label}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  paddingHorizontal: 4,
                  borderRadius: 24,
                  borderColor: d.kind === 'me' ? 'transparent' : friend ? c.accent : c.card,
                  borderWidth: 3,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  backgroundColor:
                    d.kind === 'me' ? 'rgba(26,126,255,0.19)' : friend ? c.card : c.accent,
                  elevation: d.kind === 'me' ? 0 : 4,
                }}
              >
                {friend && !cluster ? (
                  <Avatar uri={d.avatar ?? null} name={d.label} size={30} />
                ) : d.kind === 'me' ? (
                  <View
                    style={{
                      width: 21,
                      height: 21,
                      borderRadius: 11,
                      borderWidth: 3,
                      borderColor: '#fff',
                      backgroundColor: '#1477f8',
                      elevation: 3,
                    }}
                  />
                ) : d.kind === 'place' && !cluster && d.icon && d.icon !== 'pin' ? (
                  <Text style={{ fontSize: 20 }}>{mapIconLabels[d.icon].split(' ')[0]}</Text>
                ) : (
                  <Icon size={20} color={color} />
                )}
                {cluster || d.badge ? (
                  <Text
                    style={{
                      fontWeight: '700',
                      color: cluster ? color : c.card,
                      ...(!cluster
                        ? {
                            marginLeft: 3,
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 12,
                            backgroundColor: c.text,
                          }
                        : {}),
                    }}
                  >
                    {cluster ? '×' + group.length : d.badge}
                  </Text>
                ) : null}
              </View>
            </libre.Marker>
          );
        })}
      </libre.Map>
      {failed ? <Txt muted>Harita yüklenemedi. İnternet bağlantını kontrol et.</Txt> : null}
      <View style={{ backgroundColor: c.card, flexDirection: 'row', justifyContent: 'center' }}>
        {Object.entries({
          OpenFreeMap: 'https://openfreemap.org/',
          '© OpenMapTiles': 'https://openmaptiles.org/',
          '© OpenStreetMap': 'https://www.openstreetmap.org/copyright',
        }).map(([name, url]) => (
          <Pressable key={name} accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
            <Text style={{ paddingHorizontal: 4, lineHeight: 44, fontSize: 11, color: c.link }}>
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
