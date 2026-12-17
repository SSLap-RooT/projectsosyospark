import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { requestForegroundUse } from './location-disclosure';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import {
  authDiscoveryQuerySchema,
  authDiscoveryResponseSchema,
  discoveryLocationResponseSchema,
  districtsResponseSchema,
  provincesResponseSchema,
  publicEventPreviewResponseSchema,
  type AuthDiscoveryResponse,
  type Province,
  type District,
  type PublicEventPreview as SparkEvent,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { RemoteImage } from './remote-media';
import { IconCalendar, IconChevronRight, IconClose, IconCompass, IconMapPin } from './icons';
import { SelectField, f } from './forms';
import { useTheme, useThemeControl } from './ui';
import { webCopy } from './web-copy';

const PREFERENCE = 'ss-auth-discovery-location-v1';
export function AuthDiscovery({ onInvite }: { onInvite?: (slug: string) => void }) {
  const c = useTheme(),
    { dark } = useThemeControl(),
    t = webCopy.tr.entry;
  const blue = dark ? '#75B6FF' : '#0860C8';
  const [provinces, setProvinces] = useState<Province[]>([]),
    [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvince] = useState(''),
    [districtId, setDistrict] = useState('');
  const [ready, setReady] = useState(false),
    [editing, setEditing] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  const [data, setData] = useState<AuthDiscoveryResponse | null>(null),
    [locating, setLocating] = useState(false),
    [locationMessage, setLocationMessage] = useState(''),
    [slug, setSlug] = useState<string | null>(null);
  const selectionGeneration = useRef(0);
  useEffect(() => {
    let active = true;
    void Promise.all([
      api('/api/v1/locations/provinces', {}, provincesResponseSchema.parse),
      SecureStore.getItemAsync(PREFERENCE).catch(() => null),
    ])
      .then(([result, saved]) => {
        if (!active) return;
        setProvinces(result.provinces);
        if (!ready && saved) {
          try {
            const selection = authDiscoveryQuerySchema.safeParse(JSON.parse(saved));
            if (
              selection.success &&
              result.provinces.some((p) => p.id === selection.data.provinceId)
            ) {
              setProvince(selection.data.provinceId);
              setDistrict(selection.data.districtId ?? '');
            }
          } catch {}
        }
        setReady(true);
        setError(false);
      })
      .catch(() => {
        if (active) {
          setReady(true);
          setError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [retry]);
  useEffect(() => {
    setDistricts([]);
    if (!provinceId) return;
    const controller = new AbortController();
    void api(
      `/api/v1/locations/provinces/${encodeURIComponent(provinceId)}/districts`,
      { signal: controller.signal },
      districtsResponseSchema.parse,
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setDistricts(result.districts);
          setDistrict((current) => (result.districts.some((d) => d.id === current) ? current : ''));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLocationMessage(t.locationError);
      });
    return () => controller.abort();
  }, [provinceId, retry]);
  useEffect(() => {
    if (!ready || !provinceId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setData(null);
    const query = new URLSearchParams({ provinceId });
    if (districtId) query.set('districtId', districtId);
    void SecureStore.setItemAsync(
      PREFERENCE,
      JSON.stringify({ provinceId, ...(districtId ? { districtId } : {}) }),
    ).catch(() => {});
    void api(
      `/api/v1/public/discovery/events?${query}`,
      { signal: controller.signal },
      authDiscoveryResponseSchema.parse,
    )
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ready, provinceId, districtId, retry]);
  useEffect(
    () => () => {
      selectionGeneration.current += 1;
    },
    [],
  );
  const locate = async () => {
    const generation = ++selectionGeneration.current;
    setLocating(true);
    setLocationMessage('');
    try {
      const permission = await requestForegroundUse('discovery');
      if (generation !== selectionGeneration.current) return;
      if (permission === 'cancelled') return;
      if (permission === 'denied') {
        setLocationMessage(t.locationDenied);
        return;
      }
      const point = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const location = await api(
        '/api/v1/locations/discovery/resolve',
        {
          method: 'POST',
          body: { latitude: point.coords.latitude, longitude: point.coords.longitude },
        },
        discoveryLocationResponseSchema.parse,
      );
      if (generation !== selectionGeneration.current) return;
      if (!location.province) {
        setLocationMessage(t.locationError);
        return;
      }
      setProvince(location.province.id);
      setDistrict(location.district?.id ?? '');
      setEditing(false);
    } catch {
      if (generation === selectionGeneration.current) setLocationMessage(t.locationError);
    } finally {
      if (generation === selectionGeneration.current) setLocating(false);
    }
  };
  const changeProvince = (id: string) => {
    selectionGeneration.current += 1;
    setLocating(false);
    setProvince(id);
    setDistrict('');
  };
  const event = data?.events[0];
  return (
    <View style={{ marginTop: 16 }}>
      <View style={[f.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: editing }}
          onPress={() => setEditing((v) => !v)}
          style={[s.city, { backgroundColor: c.card, borderColor: c.border }]}
        >
          <IconMapPin size={16} color={blue} />
          <Text numberOfLines={1} style={[s.cityText, { color: c.text }]}>
            {provinces.find((p) => p.id === provinceId)?.name ?? t.choose}
            {districtId ? ` · ${districts.find((d) => d.id === districtId)?.name ?? ''}` : ''}
          </Text>
          <IconChevronRight size={15} color={blue} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={locating}
          onPress={() => void locate()}
          style={s.locate}
        >
          <IconCompass size={14} color={blue} />
          <Text style={[s.small, { color: blue }]}>{locating ? t.locating : t.useLocation}</Text>
        </Pressable>
      </View>
      {editing || !provinceId ? (
        <View style={{ paddingTop: 12, gap: 10 }}>
          <View style={f.row}>
            <SelectField
              label={t.city}
              value={provinceId}
              options={provinces}
              onChange={changeProvince}
              placeholder={t.choose}
            />
            <SelectField
              label={t.district}
              value={districtId}
              options={districts}
              onChange={(id) => {
                selectionGeneration.current += 1;
                setLocating(false);
                setDistrict(id);
                setEditing(false);
              }}
              disabled={!provinceId}
              placeholder={t.allDistricts}
            />
          </View>
          <Text style={[s.tiny, { color: c.muted }]}>{t.locationPrivacy}</Text>
          <View style={f.row}>
            <Text
              onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}
              style={[s.tiny, { color: c.muted, paddingVertical: 12 }]}
            >
              © OpenStreetMap
            </Text>
            <Text
              onPress={() => void Linking.openURL('https://www.geoboundaries.org/')}
              style={[s.tiny, { color: c.muted, paddingVertical: 12 }]}
            >
              geoBoundaries
            </Text>
          </View>
        </View>
      ) : null}
      {locationMessage ? (
        <Text accessibilityRole="alert" style={[s.small, { color: c.muted }]}>
          {locationMessage}
        </Text>
      ) : null}
      <View style={{ marginTop: 12 }}>
        {loading ? (
          <View style={s.state}>
            <ActivityIndicator color={blue} />
            <Text style={[s.small, { color: c.muted }]}>{t.loading}</Text>
          </View>
        ) : error ? (
          <View style={s.state}>
            <IconCompass size={30} color={blue} />
            <Text style={[s.small, { color: c.muted }]}>{t.error}</Text>
            <Pressable onPress={() => setRetry((v) => v + 1)} style={f.iconButton}>
              <Text style={[s.small, { color: blue }]}>{t.retry}</Text>
            </Pressable>
          </View>
        ) : event ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${event.title} · ${t.view}`}
            onPress={() => setSlug(event.slug)}
            style={[s.event, { backgroundColor: c.card, borderColor: c.border }]}
          >
            <View style={[s.visual, { backgroundColor: dark ? '#17344B' : '#E1F2FF' }]}>
              {event.coverUrl ? (
                <RemoteImage uri={event.coverUrl} style={StyleSheet.absoluteFill} />
              ) : (
                <IconCalendar size={42} color={blue} />
              )}
              <View style={s.date}>
                <Text style={s.day}>
                  {new Date(event.startsAt).toLocaleDateString('tr-TR', {
                    day: '2-digit',
                    timeZone: 'Europe/Istanbul',
                  })}
                </Text>
                <Text style={s.month}>
                  {new Date(event.startsAt).toLocaleDateString('tr-TR', {
                    month: 'short',
                    timeZone: 'Europe/Istanbul',
                  })}
                </Text>
              </View>
            </View>
            <View style={s.eventBody}>
              <Text numberOfLines={2} style={[s.eventTitle, { color: c.text }]}>
                {event.title}
              </Text>
              <Text style={[s.small, { color: c.muted }]}>
                {[event.districtName, event.venueName].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={[s.state, { alignItems: 'flex-start' }]}>
            <Text style={[s.cityText, { color: c.text }]}>
              {provinceId ? t.emptyTitle : t.pickTitle}
            </Text>
            <Text style={[s.small, { color: c.muted }]}>
              {provinceId ? t.emptyBody : t.pickBody}
            </Text>
          </View>
        )}
        {data?.expandedToProvince ? (
          <Text style={[s.small, { color: c.muted }]}>{t.expanded}</Text>
        ) : null}
      </View>
      <GuestEvent onInvite={onInvite} slug={slug} onClose={() => setSlug(null)} />
    </View>
  );
}

function GuestEvent({
  slug,
  onClose,
  onInvite,
}: {
  onInvite?: ((slug: string) => void) | undefined;
  slug: string | null;
  onClose: () => void;
}) {
  const c = useTheme();
  const [event, setEvent] = useState<SparkEvent | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    setEvent(null);
    setFailed(false);
    if (!slug) return;
    const controller = new AbortController();
    void api(
      `/api/v1/public/events/${encodeURIComponent(slug)}`,
      { signal: controller.signal },
      publicEventPreviewResponseSchema.parse,
    )
      .then((data) => {
        if (!controller.signal.aborted) setEvent(data.event);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [slug]);
  return (
    <Modal visible={Boolean(slug)} animationType="slide" onRequestClose={onClose}>
      <ScrollView
        contentContainerStyle={{
          padding: 24,
          paddingTop: 52,
          gap: 16,
          backgroundColor: c.bg,
          flexGrow: 1,
        }}
      >
        <Pressable
          onPress={onClose}
          accessibilityLabel="Kapat"
          accessibilityRole="button"
          style={f.iconButton}
        >
          <IconClose size={24} color={c.text} />
        </Pressable>
        {event ? (
          <>
            <Text style={[s.eventTitle, { color: c.text, fontSize: 22 }]}>{event.title}</Text>
            <Text style={[f.text, { color: c.muted }]}>
              {new Date(event.startsAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}
            </Text>
            <Text style={[f.text, { color: c.text }]}>{event.description}</Text>
            <Text style={[f.text, { color: c.text }]}>
              {event.confirmedCount} / {event.capacity} ·{' '}
              {event.attendanceMode
                ? {
                    organizer: 'Organizatör onayı',
                    event_code: 'Etkinlik kodu',
                    ticket: 'Bilet',
                    self_present: 'Kendin işaretle',
                  }[event.attendanceMode]
                : '—'}
            </Text>
            {event.status !== 'published' || Date.parse(event.endsAt) <= Date.now() ? (
              <Text style={[f.text, { color: c.text }]}>Etkinlik sona erdi</Text>
            ) : Date.parse(event.registrationDeadline) < Date.now() ||
              (event.eventType === 'scheduled' && Date.parse(event.startsAt) <= Date.now()) ? (
              <Text style={[f.text, { color: c.text }]}>Kayıt kapandı</Text>
            ) : (
              <Pressable
                onPress={() => {
                  onInvite?.(event.slug);
                  onClose();
                }}
                style={f.iconButton}
              >
                <Text style={[f.text, { color: c.link }]}>
                  {event.remainingCapacity ? 'Katılmak' : 'Yedek sıraya girmek'} için giriş yap
                </Text>
              </Pressable>
            )}
          </>
        ) : failed ? (
          <Text style={[f.text, { color: c.text }]}>Etkinlik yüklenemedi. Lütfen tekrar dene.</Text>
        ) : (
          <ActivityIndicator color={c.accent} />
        )}
      </ScrollView>
    </Modal>
  );
}

const s = StyleSheet.create({
  city: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 13,
    maxWidth: '65%',
  },
  cityText: { fontFamily: 'PlusJakartaSans', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  locate: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  small: { fontFamily: 'PlusJakartaSans', fontSize: 10, lineHeight: 16 },
  tiny: { fontFamily: 'PlusJakartaSans', fontSize: 9, lineHeight: 14 },
  state: {
    paddingVertical: 14,
    minHeight: 72,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  event: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  visual: { width: 86, minHeight: 100, alignItems: 'center', justifyContent: 'center' },
  date: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#FFFFFF',
    width: 40,
    minHeight: 46,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: { fontFamily: 'PlusJakartaSans', fontSize: 18, fontWeight: '700', color: '#122033' },
  month: {
    fontFamily: 'PlusJakartaSans',
    fontSize: 9,
    fontWeight: '700',
    color: '#0860C8',
    textTransform: 'uppercase',
  },
  eventBody: { padding: 12, flex: 1, gap: 6, justifyContent: 'center' },
  eventTitle: { fontFamily: 'PlusJakartaSans', fontSize: 13, lineHeight: 19, fontWeight: '700' },
});
