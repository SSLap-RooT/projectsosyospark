import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useMapPosition } from './use-map-position';
import * as SecureStore from 'expo-secure-store';
import {
  locationTitle,
  mapPurposes,
  backgroundUse,
  mapControl,
  requestForegroundUse,
} from './location-disclosure';
import {
  dmConversationResponseSchema,
  liveMapSchema,
  mapCategories,
  mapMeetScore,
  mapMeters,
  mapOpen,
  type LiveMap,
  type MapPoint,
  type MapPlace,
  type MapFriend,
  type MapEvent,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { useApp } from './app-context';
import { Query } from './screen-kit';
import { Button, Card, Txt, styles, useTheme, useAction } from './ui';
import { Avatar } from './remote-media';
import { IconCompass, IconMapPin, IconSettings, IconCalendar, IconUsers } from './icons';
import { saveItem, unsaveItem } from './reference-api/saved';
import { Canvas, type Dot } from './map-canvas';
import { activities, categories, Chip, clock } from './map-controls';
export { MapSettingsPage, MapPinPage } from './map-controls';

const modes = { today: 'Bugün', near: 'Yakınımda', busy: 'Hareketli' };
type Mode = keyof typeof modes;
const headings = {
  today: 'Bugün ne yapabilirim?',
  near: 'Nereye gidebilirim?',
  busy: 'Şu anda neresi hareketli?',
};
const filters = { open: 'Şimdi açık', saved: 'Kaydettiklerim', offer: 'Kampanyalı' };
const label = (p: MapPlace) =>
  p.memberCount !== undefined
    ? p.memberCount + ' SosyoSpark üyesi'
    : p.band
      ? p.band + ' üye veya üzeri'
      : 'Canlı sayı alınamadı';
const mapTime = (ms: number) => clock(Math.floor(ms / 60000 + 180) % 1440);
const maps = (p: MapPoint) =>
  'https://www.google.com/maps/search/?api=1&query=' + p.latitude + ',' + p.longitude;
function distance(a: MapPoint | null, b: MapPoint | null) {
  if (!a || !b) return '';
  const meters = mapMeters(a, b);
  return (
    (meters < 1000
      ? Math.round(meters) + ' m'
      : (meters / 1000).toFixed(1).replace('.', ',') + ' km') + ' • '
  );
}
export function LiveMapPage() {
  const { user, navigate } = useApp();
  const key = 'sosyospark.map.notice.v2.' + user.id;
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync(key).then(
      (value) => {
        if (mounted) setSeen(value === 'seen');
      },
      () => {
        if (mounted) setSeen(false);
      },
    );
    return () => {
      mounted = false;
    };
  }, [key]);
  const dismiss = (settings: boolean) => {
    // Acknowledging the explanation grants no location permission.
    void SecureStore.setItemAsync(key, 'seen').catch(() => {});
    setSeen(true);
    if (settings) navigate({ name: 'mapSettings' });
  };
  if (seen === null) return <ActivityIndicator accessibilityLabel="Canlı Harita yükleniyor" />;
  if (!seen)
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Card>
          <Txt large>{locationTitle}</Txt>
          <Txt>Canlı Harita’yı konum izni vermeden gezebilirsin.</Txt>
          <Txt>{mapPurposes}</Txt>
          <Txt>{backgroundUse}</Txt>
          <Txt muted>{mapControl}</Txt>
          <Button title="Haritaya geç" onPress={() => dismiss(false)} />
          <Button secondary title="Konum tercihlerini düzenle" onPress={() => dismiss(true)} />
        </Card>
      </ScrollView>
    );
  return (
    <Query
      embedded
      fill
      pollMs={30000}
      identity="live-map"
      load={() => api('/api/v1/mobile/map', {}, liveMapSchema.parse)}
    >
      {(data, refresh) => <MapView data={data} refresh={refresh} />}
    </Query>
  );
}

function MapView({ data, refresh }: { data: LiveMap; refresh: () => void }) {
  const { navigate } = useApp(),
    c = useTheme();
  const [mode, change] = useState<Mode>('near'),
    [list, expand] = useState(false),
    [selected, select] = useState<string[]>([]);
  const { me, focus, center, recenter, unavailable } = useMapPosition();
  const [flags, toggle] = useState<string[]>([]),
    [category, choose] = useState<MapPlace['category'] | null>(null),
    [available, onlyAvailable] = useState(false),
    [instant, onlyInstant] = useState(false);
  const [people, invite] = useState<string[]>([]),
    [friendsOnly, showPeople] = useState(false);
  const [now, tick] = useState(data.at);
  const { busy, run } = useAction();
  useEffect(() => {
    const start = Date.now();
    tick(data.at);
    const timer = setInterval(() => tick(data.at + Date.now() - start), 5000);
    return () => clearInterval(timer);
  }, [data.at]);
  const stale = now - data.at > 90000;
  const friends = data.friends
    .filter((f) => f.expires > now && !stale)
    .map((f) => ({
      ...f,
      available: f.availableUntil && f.availableUntil > now ? f.available : null,
    }))
    .filter((f) => !available || f.available);
  const group = friends.filter((f) => people.includes(f.id));
  const points = me ? [me, ...group.map((f) => f.point)] : [];
  const meeting = !!me && group.length > 0 && mode === 'near';
  const rank = (v: MapPlace) => (meeting ? mapMeetScore(v, points) : me ? mapMeters(me, v) : 0);
  const places = data.places
    .map((p) =>
      stale ? { ...p, band: null, memberCount: undefined, names: [], campaigns: [] } : p,
    )
    .filter((p) =>
      mode === 'busy'
        ? (p.memberCount ?? p.band)
        : (!category || p.category === category) &&
          (!flags.includes('open') || mapOpen(p, now)) &&
          (!flags.includes('saved') || p.saved) &&
          (!flags.includes('offer') || p.campaigns.length),
    )
    .sort(
      (a, b) =>
        (mode === 'busy' ? (b.memberCount ?? b.band ?? 0) - (a.memberCount ?? a.band ?? 0) : 0) ||
        rank(a) - rank(b),
    );
  const events = data.events.filter((e) => !instant || e.instant);
  const dots: Dot[] = [];
  if (!friendsOnly) {
    if (mode === 'today') {
      for (const event of events)
        if (event.point)
          dots.push({
            id: event.slug,
            point: event.point,
            label: event.title,
            kind: 'event',
            badge: mapTime(event.start),
          });
    } else
      for (const p of places)
        dots.push({
          id: p.profile,
          point: p,
          label: p.name + ' · ' + label(p),
          icon: p.icon,
          kind: 'place',
          badge:
            p.memberCount !== undefined ? String(p.memberCount) : p.band ? p.band + '+' : undefined,
        });
  }
  for (const f of friends)
    dots.push({ id: f.id, kind: 'friend', point: f.point, label: f.name, avatar: f.avatar });
  if (me) dots.push({ kind: 'me', point: me, id: 'me', label: 'Sen' });
  function reset() {
    select([]);
    expand(false);
    showPeople(false);
    onlyAvailable(false);
  }
  function position() {
    void run(async () => {
      const access = await requestForegroundUse('compass');
      if (access === 'cancelled') return;
      if (access === 'denied')
        return Alert.alert(
          'Konum kapalı',
          'İlçendeki yerleri konum izni vermeden de inceleyebilirsin.',
        );
      recenter();
    });
  }
  function mark(ids: string[]) {
    if (ids[0] === 'me') return;
    select(ids);
    expand(false);
  }
  function show(point: MapPoint, id: string) {
    center({ latitude: point.latitude, longitude: point.longitude });
    mark([id]);
  }
  function message(f: MapFriend, draft?: string) {
    void run(async () => {
      const result = await api(
        '/api/v1/conversations',
        { method: 'POST', body: { username: f.username } },
        dmConversationResponseSchema.parse,
      );
      navigate({ name: 'conversation', id: result.conversation.publicId, draft });
    });
  }
  const visible = (id: string) => !selected.length || selected.includes(id);
  const peopleCards = friends.filter((f) => visible(f.id));
  const placeCards = places.filter((p) => visible(p.profile));
  const eventCards = events.filter((e) => visible(e.slug));
  const total = friendsOnly ? friends.length : mode === 'today' ? events.length : places.length;
  const isDetail = selected.length > 0;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {unavailable ? (
        <Txt>Konum alınamadı. Cihazın konum ayarlarını kontrol edip pusulaya dokun.</Txt>
      ) : null}
      <View style={{ paddingHorizontal: 12, paddingTop: 5, backgroundColor: c.card }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: 'PlusJakartaSans',
                fontSize: 18,
                fontWeight: '700',
                color: c.text,
              }}
            >
              Canlı Harita
            </Text>
            <Text style={{ fontSize: 12, color: c.muted }}>
              {meeting ? 'Ortak buluşma noktaları' : headings[mode]}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Konumumu bul"
            accessibilityRole="button"
            disabled={busy}
            style={{ padding: 11 }}
            onPress={position}
          >
            <IconCompass size={22} color={c.link} />
          </Pressable>
          <Pressable
            accessibilityLabel="Konum ayarları ve hayalet modu"
            accessibilityRole="button"
            style={{ padding: 11 }}
            onPress={() => navigate({ name: 'mapSettings' })}
          >
            <IconSettings size={22} color={c.link} />
          </Pressable>
        </View>
        <View
          style={{
            flexDirection: 'row',
            gap: 4,
            backgroundColor: c.bg,
            borderRadius: 12,
            padding: 3,
            marginVertical: 5,
          }}
        >
          {(Object.keys(modes) as Mode[]).map((key) => {
            const active = mode === key,
              Icon = key === 'today' ? IconCalendar : key === 'near' ? IconMapPin : IconUsers;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                key={key}
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: 10,
                  backgroundColor: active ? c.accent : c.bg,
                  flexDirection: 'row',
                  gap: 4,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onPress={() => {
                  reset();
                  change(key);
                  center(
                    key === 'today'
                      ? (events.find((e) => e.point)?.point ?? null)
                      : (me ?? data.center),
                  );
                }}
              >
                <Icon size={16} color={active ? c.onAccent : c.muted} />
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: 'PlusJakartaSans',
                    fontSize: 12,
                    fontWeight: '600',
                    color: active ? c.onAccent : c.text,
                  }}
                >
                  {modes[key]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ height: 54 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 12, gap: 6, alignItems: 'center' }}
        >
          <Chip
            label={list || isDetail ? 'Harita' : 'Liste · ' + total}
            active={list}
            press={() => {
              if (list || isDetail) reset();
              else expand(true);
            }}
          />
          {data.showFriends ? (
            <Chip
              label={'Arkadaşlar · ' + friends.length}
              active={friendsOnly}
              press={() => {
                select([]);
                expand(!friendsOnly);
                showPeople(!friendsOnly);
              }}
            />
          ) : null}
          {friendsOnly ? (
            <Chip label="Müsait" active={available} press={() => onlyAvailable(!available)} />
          ) : mode === 'near' ? (
            <>
              {meeting ? <Chip label="Buluşmayı temizle" active press={() => invite([])} /> : null}
              {Object.entries(filters).map(([key, title]) => (
                <Chip
                  key={key}
                  label={title}
                  active={flags.includes(key)}
                  press={() => {
                    select([]);
                    toggle(flags.includes(key) ? flags.filter((k) => k !== key) : [...flags, key]);
                  }}
                />
              ))}
              {mapCategories.map((k) => (
                <Chip
                  key={k}
                  label={categories[k]}
                  active={category === k}
                  press={() => {
                    select([]);
                    choose(category === k ? null : k);
                  }}
                />
              ))}
            </>
          ) : mode === 'today' ? (
            <Chip
              label="Anlık buluşmalar"
              active={instant}
              press={() => {
                select([]);
                onlyInstant(!instant);
              }}
            />
          ) : null}
          <Chip label="Müsaitlik ve hayalet modu" press={() => navigate({ name: 'mapSettings' })} />
          <Chip label="Yenile" press={refresh} />
        </ScrollView>
      </View>
      {!list ? (
        <Canvas
          center={focus ?? data.places[0] ?? data.center ?? friends[0]?.point ?? null}
          dots={dots}
          select={mark}
          focus={focus}
        />
      ) : null}
      {stale ? <Txt muted>Bağlantı güncel değil. Canlı bilgiler gizlendi.</Txt> : null}
      {list || isDetail ? (
        <ScrollView
          style={isDetail ? { maxHeight: '44%' } : { flex: 1 }}
          contentContainerStyle={styles.page}
        >
          {friendsOnly ? (
            <>
              <Txt muted>
                Arkadaşların yaklaşık konumlarını paylaşır. Bir işletmede oldukları anlamına gelmez.
              </Txt>
              {group.length ? (
                <Button
                  title={me ? 'Ortak buluşma yeri bul' : 'Önce konumumu bul'}
                  onPress={() => {
                    if (!me) return position();
                    reset();
                    change('near');
                    choose(null);
                    toggle([]);
                    expand(true);
                  }}
                />
              ) : null}
            </>
          ) : null}
          {meeting && !friendsOnly ? (
            <Txt muted>
              Sen ve {group.length} arkadaşın için en uzun kuş uçuşu mesafeyi azaltan yerler. Daveti
              göndermeden önce düzenleyebilirsin.
            </Txt>
          ) : null}
          {!friendsOnly && mode !== 'today'
            ? placeCards.map((p) => {
                const open = mapOpen(p, now);
                return (
                  <Card key={p.profile}>
                    <Txt large>{p.name}</Txt>
                    <Txt>
                      {distance(me, p)}
                      {categories[p.category]} · {p.district}
                    </Txt>
                    <Txt large>{label(p)}</Txt>
                    {p.names?.length ? <Txt>Adını paylaşanlar · {p.names.join(' · ')}</Txt> : null}
                    <Txt muted>{p.address}</Txt>
                    {open !== null ? <Txt>{open ? 'Şu anda açık' : 'Şu anda kapalı'}</Txt> : null}
                    {p.hours.length ? (
                      <Txt>Yoğun saatler · {p.hours.map((h) => clock(h * 60)).join(' / ')}</Txt>
                    ) : null}
                    {p.campaigns.map((campaign) => (
                      <Button
                        key={campaign.id}
                        title={campaign.title + ' · ' + campaign.benefit}
                        onPress={() => navigate({ name: 'campaign', id: campaign.id })}
                      />
                    ))}
                    <View style={styles.row}>
                      {list ? <Chip label="Haritada gör" press={() => show(p, p.profile)} /> : null}
                      <Button
                        title="İşletme"
                        onPress={() => navigate({ name: 'organization', slug: p.slug })}
                      />
                      <Chip
                        label="Yol tarifi"
                        press={() =>
                          void Linking.openURL(
                            'https://www.google.com/maps/dir/?api=1&destination=' +
                              p.latitude +
                              ',' +
                              p.longitude,
                          )
                        }
                      />
                      <Chip
                        label={p.saved ? 'Kaydedildi' : 'Kaydet'}
                        active={p.saved}
                        press={() =>
                          void run(async () => {
                            await (p.saved ? unsaveItem : saveItem)('organization', p.profile);
                            refresh();
                          })
                        }
                      />
                      <Chip
                        label="Anlık buluşma oluştur"
                        press={() =>
                          navigate({
                            name: 'eventCreate',
                            venue: { name: p.name, address: p.address ?? p.district, url: maps(p) },
                          })
                        }
                      />
                    </View>
                    {meeting
                      ? group.map((f) => (
                          <Button
                            key={f.id}
                            secondary
                            title={f.name + ' • Davet hazırla'}
                            onPress={() =>
                              message(f, p.name + ' konumunda buluşalım mı? ' + maps(p))
                            }
                          />
                        ))
                      : null}
                  </Card>
                );
              })
            : null}
          {!friendsOnly && mode === 'today'
            ? eventCards.map((e) => <EventCard key={e.slug} e={e} now={now} me={me} show={show} />)
            : null}
          {friendsOnly || isDetail
            ? peopleCards.map((f) => (
                <Card key={f.id}>
                  <View style={styles.row}>
                    <Avatar name={f.name} uri={f.avatar} size={40} />
                    <Txt large>{f.name}</Txt>
                  </View>
                  <Txt muted>
                    Yaklaşık konum · {Math.max(0, Math.floor((now - f.at) / 60000)) || '<1'} dk önce
                  </Txt>
                  {f.available ? <Txt>{activities[f.available]} için müsait</Txt> : null}
                  <View style={styles.row}>
                    <Chip label="Haritada gör" press={() => show(f.point, f.id)} />
                    <Chip label="Mesaj" press={() => message(f)} />
                    <Chip
                      label={people.includes(f.id) ? 'Seçildi' : 'Birlikte buluş'}
                      active={people.includes(f.id)}
                      press={() => {
                        invite(
                          people.includes(f.id)
                            ? people.filter((id) => id !== f.id)
                            : [...people, f.id],
                        );
                        select([]);
                        showPeople(true);
                        expand(true);
                      }}
                    />
                  </View>
                </Card>
              ))
            : null}
          {list && total === 0 ? (
            <Txt>
              {friendsOnly
                ? 'Şu an konum paylaşan arkadaşın yok.'
                : mode === 'today'
                  ? 'Bugün için uygun etkinlik yok.'
                  : mode === 'busy'
                    ? 'Henüz gösterilebilecek yoğunluk yok.'
                    : 'Bu seçimde doğrulanmış işletme yok.'}
            </Txt>
          ) : null}
          {mode === 'today' && !friendsOnly ? (
            <Button title="Etkinlik oluştur" onPress={() => navigate({ name: 'eventCreate' })} />
          ) : null}
          {isDetail ? <Button secondary title="Haritaya dön" onPress={reset} /> : null}
        </ScrollView>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => expand(true)}
          style={{
            paddingHorizontal: 16,
            paddingVertical: 10,
            backgroundColor: c.card,
            borderTopWidth: 1,
            borderColor: c.border,
          }}
        >
          <Text style={{ color: c.link, fontWeight: '700' }}>
            {mode === 'today' ? events.length + ' etkinlik' : places.length + ' işletme'} · Listeyi
            aç ›
          </Text>
          <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>
            {mode === 'today'
              ? 'Konumu bilinmeyen etkinlikler listede.'
              : mode === 'busy'
                ? '10 dakika ve üzeri · Sayıma katılan üyeler · ' + mapTime(data.at)
                : 'Doğrulanmış yerler · ' + mapTime(data.at) + ' itibarıyla'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
function EventCard({
  e,
  now,
  me,
  show,
}: {
  e: MapEvent;
  now: number;
  me: MapPoint | null;
  show: (point: MapPoint, id: string) => void;
}) {
  const { navigate } = useApp();
  return (
    <Card>
      <Txt large>{e.title}</Txt>
      <Txt>
        {e.recommended ? 'İlgi alanın • ' : ''}
        {e.instant ? 'Anlık • ' : ''}
        {e.start <= now ? 'Devam ediyor' : mapTime(e.start)} ·{' '}
        {now >= e.until ? 'Kayıt kapandı' : e.left ? e.left + ' yer kaldı' : 'Dolu'}
      </Txt>
      <Txt muted>
        {distance(me, e.point)}
        {e.place ?? 'Konum ayrıntıları etkinlikte'}
      </Txt>
      <View style={styles.row}>
        <Button title="Etkinliğe git" onPress={() => navigate({ name: 'event', slug: e.slug })} />
        {e.point ? <Chip label="Haritada gör" press={() => show(e.point!, e.slug)} /> : null}
      </View>
    </Card>
  );
}
