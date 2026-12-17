import { BusinessCoordinates } from './business-coordinates';
import React, { useState } from 'react';
import { Alert, Linking, Pressable, Switch, Text, View } from 'react-native';
import {
  mapSettingsSchema,
  mapCategories,
  mapIcons,
  mapIconLabels,
  mapActivities,
  mapVenueEditorSchema,
  type MapPoint,
  type MapConsent,
  type MapSettings,
  type MapVenueEditor,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { Query } from './screen-kit';
import { Button, Card, Field, Txt, useTheme, styles, useAction } from './ui';
import { Canvas } from './map-canvas';
import {
  locationTitle,
  periods,
  trackingNotice,
  mapPurposes,
  backgroundUse,
} from './location-disclosure';
import { permission, updateTracking } from './map-tracking';
import { ApiError } from './api-client';
export const categories = {
  cafe: 'Kafe',
  food: 'Yemek',
  sport: 'Spor',
  culture: 'Kültür',
  games: 'Oyun',
  outdoor: 'Açık hava',
  other: 'Diğer',
};
export const activities = {
  coffee: 'Kahve',
  walk: 'Yürüyüş',
  game: 'Oyun',
  food: 'Yemek',
  talk: 'Sohbet',
  event: 'Etkinlik',
};
export function Chip({
  label,
  active,
  press,
}: {
  label: string;
  active?: boolean;
  press: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={press}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 12,
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
        borderRadius: 24,
        borderWidth: 1,
        backgroundColor: active ? c.accent : c.card,
        borderColor: active ? c.accent : c.border,
      })}
    >
      <Text
        style={{
          fontSize: 13,
          color: active ? c.onAccent : c.text,
          fontFamily: 'PlusJakartaSans',
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Toggle({
  title,
  on,
  change,
}: {
  title: string;
  on: boolean;
  change: (v: boolean) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Txt>{title}</Txt>
      </View>
      <Switch
        accessibilityLabel={title}
        trackColor={{ true: c.accent }}
        value={on}
        onValueChange={change}
      />
    </View>
  );
}
function initial(p: MapSettings): MapConsent {
  return {
    consent: true,
    showFriends: p.showFriends,
    count: p.count,
    countVersion: 2,
    showName: p.showName ?? false,
    excluded: p.excluded,
    background: p.background,
    available: p.available,
    share: !p.shareUntil
      ? 'off'
      : p.shareUntil > 1e13
        ? 'always'
        : p.shareUntil - Date.now() <= 3600000
          ? 'hour'
          : 'today',
  };
}
export function MapSettingsPage() {
  return (
    <Query
      identity="map-settings"
      load={() => api('/api/v1/mobile/map/settings', {}, mapSettingsSchema.parse)}
    >
      {(p, refresh) => <Preferences p={p} refresh={refresh} />}
    </Query>
  );
}
function Preferences({ p, refresh }: { p: MapSettings; refresh: () => void }) {
  const [v, set] = useState(() => initial(p)),
    [search, filter] = useState(''),
    [limit, more] = useState(20);
  const { busy, run } = useAction();
  const change = (fields: Partial<MapConsent>) => set((previous) => ({ ...previous, ...fields }));
  const sharing = v.share !== 'off',
    active = sharing || v.count;
  const friends = p.friends.filter((f) =>
    (f.name + ' ' + f.username).toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr')),
  );
  const save = (next: MapConsent) =>
    run(async () => {
      const started = next.share !== 'off' || next.count;
      if (started && !(await permission(next.background))) {
        Alert.alert(
          'Konum izni gerekli',
          'Seçtiğin izin verilmedi. Mevcut ayarlar değişmedi. İzinleri cihaz ayarlarından düzenleyebilirsin.',
          [{ text: 'Kapat' }, { text: 'Ayarları aç', onPress: () => void Linking.openSettings() }],
        );
        return;
      }
      try {
        const saved = await updateTracking(next);
        set(initial(saved));
        refresh();
        Alert.alert(
          'Canlı Harita',
          started
            ? 'Konum tercihlerin güncellendi.'
            : 'Hayalet modu açık. Kendi konumun paylaşılmıyor ve sayıma katılmıyorsun.',
        );
      } catch {
        Alert.alert(
          'Tercihler doğrulanamadı',
          'Bu cihazda güncelleme durduruldu. Bağlantını kontrol edip yeniden kaydet. Önceki konum en geç 185 saniyede kaybolur.',
        );
      }
    });
  return (
    <>
      <Txt large>Canlı Harita</Txt>
      <Txt muted>
        Harita zemini OpenFreeMap üzerinden yüklenir. Görüntülediğin bölgeye ilişkin harita
        istekleri bu sağlayıcıya gider.
      </Txt>
      <Card>
        <Txt muted>
          {p.otherDevice
            ? 'Başka bir cihazdaki paylaşımı buradan durdurabilir veya bu cihaza taşıyabilirsin.'
            : p.revision
              ? 'Konum iznin kayıtlı. Paylaşım ve sayım güncel ölçümlere bağlıdır.'
              : 'Hayalet modu açık • Konumun gizli.'}
        </Txt>
        <Button
          title="Hayalet modunu aç · İkisini de durdur"
          disabled={busy}
          onPress={() =>
            void save({
              ...v,
              share: 'off',
              showName: false,
              count: false,
              background: false,
              available: null,
            })
          }
        />
        <Toggle
          title="Arkadaşlarımı haritada göster"
          on={v.showFriends}
          change={(showFriends) => change({ showFriends })}
        />
        <Txt muted>Bu seçenek yalnızca gördüklerini değiştirir.</Txt>
      </Card>
      <Card>
        <Txt large>Konumumu paylaş</Txt>
        <Txt>
          Yaklaşık konumun ve varsa müsaitliğin, aşağıda hariç tuttukların dışında mevcut ve yeni
          arkadaşlarına görünür.
        </Txt>
        <View style={styles.row}>
          {(Object.keys(periods) as MapConsent['share'][]).map((share) => (
            <Chip
              key={share}
              label={periods[share]}
              active={v.share === share}
              press={() => change({ share, ...(share === 'off' ? { available: null } : {}) })}
            />
          ))}
        </View>
        {sharing ? (
          <>
            <Txt muted>
              Süre kaydettiğinde başlar. “Bugün” Türkiye saatiyle gece yarısında sona erer.
            </Txt>
            <Txt>Bir saatliğine müsaitim</Txt>
            <View style={styles.row}>
              {mapActivities.map((a) => (
                <Chip
                  key={a}
                  label={activities[a]}
                  active={v.available === a}
                  press={() => change({ available: v.available === a ? null : a })}
                />
              ))}
            </View>
          </>
        ) : null}
        {sharing || v.showName ? (
          <>
            <Txt>Konumumu gizlediklerim ({v.excluded.length})</Txt>
            <Field label="Arkadaş ara" value={search} onChangeText={filter} />
            {friends.slice(0, limit).map((f) => (
              <Toggle
                key={f.id}
                title={'@' + f.username + ' • Gizle'}
                on={v.excluded.includes(f.id)}
                change={(on) =>
                  change({
                    excluded: on ? [...v.excluded, f.id] : v.excluded.filter((id) => id !== f.id),
                  })
                }
              />
            ))}
            {friends.length > limit ? (
              <Button secondary title="Daha fazla göster" onPress={() => more(limit + 20)} />
            ) : null}
          </>
        ) : null}
      </Card>
      <Card>
        <Toggle
          title="İşletmedeki üye sayısına dahil ol"
          on={v.count}
          change={(count) => change({ count, showName: count && !!v.showName })}
        />
        <Txt muted>
          En az 10 dakika aynı işletmede kaldığında sayıma katılırsın. Tek kişi olsan da tam sayı
          görünür. Adın ayrı iznin olmadan gösterilmez.
        </Txt>
        {v.count ? (
          <>
            <Toggle
              title="İşletmede adımı göster"
              on={!!v.showName}
              change={(showName) => change({ showName })}
            />
            <Txt muted>
              İşletmeyle aynı il ve ilçedeki üyeler, arkadaşın olmasalar da adını görebilir.
              Gizlediklerin ve engellenenler göremez. Bu izin arkadaş konum paylaşımından
              bağımsızdır.
            </Txt>
          </>
        ) : null}
        {active ? (
          <Toggle
            title="Ekran kilitliyken de güncelle"
            on={v.background}
            change={(background) => change({ background })}
          />
        ) : null}
        <Txt large>{locationTitle}</Txt>
        <Txt>{mapPurposes}</Txt>
        <Txt>{backgroundUse}</Txt>
        <Txt muted>
          Ham koordinatlar kaydedilmez. Son güncellemeden sonra yaklaşık konum veya işletme
          eşleşmesi en geç 185 saniyede geçersiz olur. Anonim yoğunluk aralıkları 28 gün saklanır.
          Arka planda konum kullanımı pil tüketimini artırabilir.
        </Txt>
        <Button
          disabled={busy}
          title={active ? 'Onayla ve kaydet' : 'Tercihleri kaydet'}
          onPress={() =>
            active
              ? Alert.alert(locationTitle, trackingNotice(v, p.otherDevice), [
                  { text: 'Vazgeç', style: 'cancel' },
                  { text: 'İzin ver', onPress: () => void save(v) },
                ])
              : void save({ ...v, background: false })
          }
        />
      </Card>
    </>
  );
}
export function clock(m: number | null) {
  return m === null
    ? ''
    : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
export function MapPinPage({ profile }: { profile: string }) {
  return (
    <Query
      identity={'map-venue/' + profile}
      load={() => api('/api/v1/mobile/map/venue/' + profile, {}, mapVenueEditorSchema.parse)}
    >
      {(v, refresh) => <Editor key={JSON.stringify(v)} value={v} refresh={refresh} />}
    </Query>
  );
}
function Editor({ value, refresh }: { value: MapVenueEditor; refresh: () => void }) {
  const [pin, place] = useState<MapPoint | null>(value.pin),
    [icon, setIcon] = useState(value.icon ?? 'pin'),
    [category, choose] = useState(value.pin?.category ?? 'other');
  const pending = value.change?.status === 'pending';
  const changed =
    !!value.reviewed &&
    (!value.pin || pin?.latitude !== value.pin.latitude || pin?.longitude !== value.pin.longitude);
  const format = (point: MapPoint | null) => (point ? point.latitude + ', ' + point.longitude : '');
  const { busy, run } = useAction();
  function confirm(remove: boolean) {
    Alert.alert(
      remove ? 'İşareti kaldır' : 'İşletme konumunu doğrula',
      remove
        ? 'Yönetici onayından sonra işaret ve geçmiş yoğun saatler kaldırılacak.'
        : 'Bu noktanın müşteriye açık işletme girişi olduğunu ve üyelerle paylaşılmasını onaylıyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: remove ? 'Kaldır' : 'Doğrula',
          onPress: () =>
            void run(async () => {
              try {
                await api('/api/v1/mobile/map/venue', {
                  method: 'POST',
                  body: remove
                    ? { profile: value.profile, remove: true }
                    : {
                        profile: value.profile,
                        latitude: pin?.latitude,
                        longitude: pin?.longitude,
                        confirmed: true,
                        category,
                      },
                });

                refresh();
                Alert.alert(
                  remove || changed ? 'Talep yönetici onayına gönderildi' : 'Konum doğrulandı',
                );
              } catch (error) {
                if (error instanceof ApiError && error.status === 409) {
                  refresh();
                  Alert.alert('Bekleyen bir konum talebin var.');
                  return;
                }
                if (error instanceof ApiError && error.status === 400)
                  Alert.alert(
                    'Noktayı kontrol et',
                    'İşaret işletmenin kayıtlı olduğu il ve ilçe sınırlarında olmalı.',
                  );
                else throw error;
              }
            }),
        },
      ],
    );
  }
  return (
    <>
      <Txt large>{value.name}</Txt>
      <Card>
        <Txt large>Harita ikonu seç</Txt>
        <View style={styles.row}>
          {mapIcons.map((k) => (
            <Chip key={k} label={mapIconLabels[k]} active={icon === k} press={() => setIcon(k)} />
          ))}
        </View>
        <Button
          title="İkonu kaydet"
          disabled={busy || icon === (value.icon ?? 'pin')}
          onPress={() =>
            void run(async () => {
              await api('/api/v1/mobile/map/venue', {
                method: 'POST',
                body: { profile: value.profile, icon },
              });
              refresh();
              Alert.alert('Harita ikonu güncellendi');
            })
          }
        />
      </Card>
      <Txt>{value.address ?? 'Müşteri girişi'}</Txt>
      <Txt muted>{value.pin ? 'Yayındaki konum · ' + format(value.pin) : 'Yayında konum yok'}</Txt>
      {value.change ? (
        <Txt>
          {pending
            ? 'Yönetici onayı bekleniyor. Yayındaki konum değişmedi.'
            : 'Talep reddedildi. ' + value.change.reason}{' '}
          {value.change.proposed ? format(value.change.proposed) : 'İşareti kaldır'}
        </Txt>
      ) : null}
      <BusinessCoordinates
        key={format(value.pin)}
        initial={format(value.pin)}
        disabled={busy || pending}
        onPreview={place}
      />
      <Txt muted>
        İlk doğrulamadan sonra konumu değiştirmek veya kaldırmak için yönetici onayı gerekir.
      </Txt>
      <View style={{ height: 345 }}>
        <Canvas
          center={value.pin ?? value.center}
          zoom={value.pin ? 16 : 12}
          focus={pin}
          dots={pin ? [{ id: 'pin', kind: 'place', point: pin, label: value.name }] : []}
        />
      </View>
      <Card>
        <Txt>İşletme türü</Txt>
        <View style={styles.row}>
          {mapCategories.map((k) => (
            <Chip key={k} label={categories[k]} active={category === k} press={() => choose(k)} />
          ))}
        </View>
        <Txt muted>Çalışma saatleri işletme profilindeki haftalık takvimden gelir.</Txt>
        <Button
          title={changed ? 'Değişikliği onaya gönder' : 'İşareti doğrula ve yayınla'}
          disabled={busy || pending || !pin}
          onPress={() => confirm(false)}
        />
        {value.pin ? (
          <Button
            secondary
            title="Kaldırma talebi gönder"
            disabled={busy || pending}
            onPress={() => confirm(true)}
          />
        ) : null}
      </Card>
    </>
  );
}
