import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, ScrollView, View } from 'react-native';
import {
  pharmacyListingSchema,
  provincesResponseSchema,
  districtsResponseSchema,
  type PharmacyListing,
  type Province,
  type District,
  type SessionUser,
} from '@sosyospark/contracts';
import { api, API_ORIGIN } from './runtime';
import { SelectField } from './forms';
import { Button, Card, Txt, styles, useTheme } from './ui';

export function PharmaciesPage({ user }: { user: SessionUser }) {
  const c = useTheme();
  const [provinces, setProvinces] = useState<Province[]>([]),
    [districts, setDistricts] = useState<District[]>([]),
    [provinceId, setProvince] = useState(user.location?.provinceId ?? ''),
    [districtId, setDistrict] = useState(user.location?.districtId ?? ''),
    [districtsFor, setDistrictsFor] = useState(''),
    [listing, setListing] = useState<PharmacyListing | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void api(
      '/api/v1/locations/provinces',
      { signal: controller.signal },
      provincesResponseSchema.parse,
    )
      .then((data) => {
        if (!controller.signal.aborted) setProvinces(data.provinces);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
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
      .then((data) => {
        if (!controller.signal.aborted) {
          setDistricts(data.districts);
          setDistrictsFor(provinceId);
          setDistrict((current) => (data.districts.some((d) => d.id === current) ? current : ''));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDistrict('');
          setDistrictsFor(provinceId);
          setError(true);
        }
      });
    return () => controller.abort();
  }, [provinceId, retry]);
  const city = provinces.find((p) => p.id === provinceId),
    district = districts.find((d) => d.id === districtId);
  useEffect(() => {
    setListing(null);
    if (!city || (districtId && districtsFor !== city.id)) return;
    const query = new URLSearchParams({ city: city.slug });
    if (district) query.set('district', district.slug);
    let active = true,
      inflight = false;
    const controller = new AbortController();
    const update = async () => {
      if (inflight || AppState.currentState !== 'active' || !active) return;
      inflight = true;
      setLoading(true);
      setError(false);
      const requestController = new AbortController();
      const abort = () => requestController.abort();
      controller.signal.addEventListener('abort', abort, { once: true });
      const timeout = setTimeout(abort, 9000);
      try {
        // This existing public web endpoint has no API session authentication.
        // Keep credentials omitted and do not loosen the private API path allowlist.
        const response = await fetch(`${API_ORIGIN}/nobetci-eczaneler/veri?${query}`, {
          credentials: 'omit',
          redirect: 'error',
          headers: { Accept: 'application/json' },
          signal: requestController.signal,
        });
        if (!response.ok) throw new Error('Duty list unavailable');
        const data = pharmacyListingSchema.parse(await response.json());
        if (active) setListing(data);
      } catch {
        if (active) {
          setError(true);
          setListing(null);
        }
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener('abort', abort);
        inflight = false;
        if (active) setLoading(false);
      }
    };
    void update();
    const timer = setInterval(() => void update(), 60_000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void update();
    });
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      listener.remove();
    };
  }, [city?.slug, district?.slug, districtId, districtsFor, retry]);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Txt large translateText>
        Nöbetçi eczaneler
      </Txt>
      <Txt muted translateText>
        İl ve ilçene göre nöbetçi eczanelerin adres ve telefon bilgilerini gör.
      </Txt>
      <View style={styles.row}>
        <SelectField
          label="İl"
          value={provinceId}
          options={provinces}
          placeholder="İl seç"
          onChange={(id) => {
            setProvince(id);
            setDistrict('');
          }}
        />
        <SelectField
          label="İlçe"
          value={districtId}
          options={districts}
          placeholder="Tüm ilçeler"
          disabled={!provinceId}
          onChange={setDistrict}
        />
      </View>
      <Txt translateText>Gitmeden önce eczaneyi arayıp nöbeti doğrula.</Txt>
      {loading ? (
        <ActivityIndicator accessibilityLabel="Nöbet listesi yükleniyor…" color={c.accent} />
      ) : null}
      {error ? (
        <Txt translateText>Nöbet listesi şu anda alınamadı.</Txt>
      ) : listing?.status === 'pending' ? (
        <Txt translateText>Bu bölge için güncel nöbet listesi henüz doğrulanamadı.</Txt>
      ) : listing?.status === 'official_empty' ? (
        <Txt translateText>Kaynak bu bölge için nöbetçi eczane bildirmedi.</Txt>
      ) : null}
      {listing?.truncated ? (
        <Txt muted translateText>
          Listenin tamamı için ilçe seç.
        </Txt>
      ) : null}
      {listing?.pharmacies.map((p) => (
        <Card key={p.id}>
          <Txt large>{p.name}</Txt>
          <Txt muted>{p.district}</Txt>
          <Txt>{p.address ?? 'Adres bildirilmedi'}</Txt>
          {p.dutyStart && p.dutyEnd ? (
            <Txt muted>
              {new Date(p.dutyStart).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} –{' '}
              {new Date(p.dutyEnd).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}
            </Txt>
          ) : (
            <Txt muted translateText>
              Nöbet saati bildirilmedi
            </Txt>
          )}
          {p.phoneE164 ? (
            <Button
              title={p.phone ?? 'Ara'}
              onPress={() => void Linking.openURL(`tel:${p.phoneE164}`)}
            />
          ) : (
            <Txt muted translateText>
              Telefon bildirilmedi
            </Txt>
          )}
          {p.address ? (
            <Button
              secondary
              title="Haritada göster"
              onPress={() =>
                void Linking.openURL(
                  `geo:0,0?q=${encodeURIComponent(`${p.name} ${p.address} ${p.district}`)}`,
                )
              }
            />
          ) : null}
        </Card>
      ))}
      <Button secondary title="Yenile" onPress={() => setRetry((v) => v + 1)} />
      <Button
        secondary
        title="Veri · Eczane Adresi"
        onPress={() => void Linking.openURL('https://eczaneadresi.com')}
      />
      <Button
        secondary
        title="Resmî nöbet listesi"
        onPress={() =>
          void Linking.openURL('https://www.turkiye.gov.tr/saglik-titck-nobetci-eczane-sorgulama')
        }
      />
      {listing?.fetchedAt ? (
        <Txt muted>
          Kaynaktan alınma zamanı:{' '}
          {new Date(listing.fetchedAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}
        </Txt>
      ) : null}
    </ScrollView>
  );
}
