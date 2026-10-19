'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  authDiscoveryQuerySchema,
  type AuthDiscoveryResponse,
  type District,
  type Province,
} from '@sosyospark/contracts';
import { IconCalendar, IconChevronRight, IconCompass, IconMapPin } from '../../components/icons';
import type { Locale } from '../locale';
import { listDistricts, listProvinces } from './api';
import { fetchAuthDiscovery, resolveDiscoveryLocation } from './auth-discovery-api';
import { authDiscoveryCopy } from './auth-discovery-copy';

export const DISCOVERY_LOCATION_KEY = 'ss-auth-discovery-location-v1';

export function AuthDiscovery({ locale }: { locale: Locale }) {
  const t = authDiscoveryCopy[locale];
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [data, setData] = useState<AuthDiscoveryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [locationsError, setLocationsError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [retry, setRetry] = useState(0);
  const geoRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    setLocationsError(false);
    void listProvinces()
      .then(({ provinces: items }) => {
        if (!active) return;
        setProvinces(items);
        if (!ready) {
          try {
            const saved = authDiscoveryQuerySchema.safeParse(
              JSON.parse(localStorage.getItem(DISCOVERY_LOCATION_KEY) ?? 'null'),
            );
            if (saved.success && items.some((p) => p.id === saved.data.provinceId)) {
              setProvinceId(saved.data.provinceId);
              setDistrictId(saved.data.districtId ?? '');
            }
          } catch {
            /* Storage is optional. */
          }
        }
        setReady(true);
      })
      .catch(() => {
        if (active) {
          setLocationsError(true);
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
    // Preference is restored only on the first successful city request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry]);

  useEffect(() => {
    if (!provinceId) return;
    let active = true;
    setDistrictsLoading(true);
    setDistricts([]);
    void listDistricts(provinceId)
      .then(({ districts: items }) => {
        if (!active) return;
        setDistricts(items);
        setDistrictId((current) => (items.some((d) => d.id === current) ? current : ''));
      })
      .catch(() => {
        if (active) {
          setLocationMessage(t.locationError);
          setDistrictId('');
        }
      })
      .finally(() => {
        if (active) setDistrictsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [provinceId, retry, t.locationError]);

  useEffect(() => {
    if (!ready || !provinceId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setData(null);
    const selection = { provinceId, ...(districtId ? { districtId } : {}) };
    try {
      localStorage.setItem(DISCOVERY_LOCATION_KEY, JSON.stringify(selection));
    } catch {
      /* Optional preference. */
    }
    void fetchAuthDiscovery(selection, controller.signal)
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
  }, [provinceId, districtId, ready, retry]);

  useEffect(() => () => geoRequest.current?.abort(), []);

  function cancelLocation() {
    geoRequest.current?.abort();
    setLocating(false);
    setLocationMessage('');
    setData(null);
  }

  function locate() {
    geoRequest.current?.abort();
    if (!navigator.geolocation) {
      setLocationMessage(t.locationError);
      setEditing(true);
      return;
    }
    const controller = new AbortController();
    geoRequest.current = controller;
    setLocating(true);
    setLocationMessage('');
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        if (controller.signal.aborted) return;
        try {
          const result = await resolveDiscoveryLocation(
            coords.latitude,
            coords.longitude,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (!result.province) {
            setLocationMessage(t.locationError);
            setEditing(true);
            return;
          }
          setProvinceId(result.province.id);
          setDistrictId(result.district?.id ?? '');
          setEditing(false);
        } catch {
          if (!controller.signal.aborted) {
            setLocationMessage(t.locationError);
            setEditing(true);
          }
        } finally {
          if (!controller.signal.aborted) setLocating(false);
        }
      },
      (failure) => {
        if (controller.signal.aborted) return;
        setLocating(false);
        setLocationMessage(failure.code === 1 ? t.locationDenied : t.locationError);
        setEditing(true);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  const city = provinces.find((p) => p.id === provinceId);
  const district = districts.find((d) => d.id === districtId);
  const dateLocale = locale === 'tr' ? 'tr-TR' : locale === 'de' ? 'de-DE' : 'en-GB';
  return (
    <section className="auth-discovery" aria-label={t.upcoming}>
      <div className="auth-discovery__location">
        <button
          type="button"
          className="auth-discovery__city"
          onClick={() => setEditing(!editing)}
          aria-expanded={editing}
          aria-controls="auth-discovery-location"
        >
          <IconMapPin size={18} />
          <span>{city ? `${city.name}${district ? ` / ${district.name}` : ''}` : t.choose}</span>
          <span aria-hidden="true">⌄</span>
        </button>
        <button
          type="button"
          className="auth-discovery__locate"
          onClick={locate}
          disabled={locating}
          aria-describedby="auth-location-privacy"
        >
          <IconCompass size={16} />
          {locating ? t.locating : t.useLocation}
        </button>
      </div>
      <div id="auth-discovery-location" className="auth-discovery__picker" hidden={!editing}>
        <label>
          {t.city}
          <select
            value={provinceId}
            disabled={!ready || !provinces.length}
            onChange={(event) => {
              cancelLocation();
              setProvinceId(event.target.value);
              setDistrictId('');
              setDistricts([]);
            }}
          >
            <option value="">{t.choose}</option>
            {provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.district}
          <select
            value={districtId}
            disabled={!provinceId || districtsLoading}
            onChange={(event) => {
              cancelLocation();
              setDistrictId(event.target.value);
              setEditing(false);
            }}
          >
            <option value="">{t.allDistricts}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <p id="auth-location-privacy">
          {t.locationPrivacy}{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap
          </a>{' '}
          ·{' '}
          <a href="https://www.geoboundaries.org/" target="_blank" rel="noreferrer">
            geoBoundaries
          </a>
        </p>
      </div>
      {locationMessage ? (
        <p className="auth-discovery__message" role="status">
          {locationMessage}
        </p>
      ) : null}
      <div className="auth-discovery__label">
        <span>{t.nearby}</span>
        <IconCalendar size={15} />
      </div>
      <div className="auth-discovery__events" aria-busy={loading}>
        {loading ? (
          <div className="auth-discovery__state auth-discovery__state--loading" role="status">
            <IconCalendar size={30} />
            <p>{t.loading}</p>
          </div>
        ) : error || locationsError ? (
          <div className="auth-discovery__state" role="status">
            <IconCompass size={30} />
            <p>{t.error}</p>
            <button type="button" onClick={() => setRetry((v) => v + 1)}>
              {t.retry}
            </button>
          </div>
        ) : data?.events.length ? (
          data.events.map((event) => {
            const date = new Date(event.startsAt);
            const prefix =
              locale === 'tr'
                ? '/etkinlikler'
                : locale === 'en'
                  ? '/en/events'
                  : '/de/veranstaltungen';
            return (
              <Link
                key={event.slug}
                className="auth-event"
                href={`${prefix}/${encodeURIComponent(event.slug)}`}
                prefetch={false}
                aria-label={`${event.title} · ${t.view}`}
              >
                <div className="auth-event__visual">
                  {event.coverUrl ? (
                    <img
                      src={event.coverUrl}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  ) : null}
                  <IconCalendar size={42} />
                  <time className="auth-event__date" dateTime={event.startsAt}>
                    <strong>
                      {new Intl.DateTimeFormat(dateLocale, {
                        day: '2-digit',
                        timeZone: 'Europe/Istanbul',
                      }).format(date)}
                    </strong>
                    <span>
                      {new Intl.DateTimeFormat(dateLocale, {
                        month: 'short',
                        timeZone: 'Europe/Istanbul',
                      }).format(date)}
                    </span>
                  </time>
                </div>
                <div className="auth-event__body">
                  <span className="auth-event__type">{t.events}</span>
                  <h3>{event.title}</h3>
                  <p>
                    <IconMapPin size={13} />
                    <span>
                      {event.districtName ?? city?.name}
                      {event.venueName ? ` · ${event.venueName}` : ''}
                    </span>
                  </p>
                  <span className="auth-event__time">
                    {new Intl.DateTimeFormat(dateLocale, {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Europe/Istanbul',
                    }).format(date)}
                    <IconChevronRight size={16} />
                  </span>
                </div>
              </Link>
            );
          })
        ) : (
          <div className="auth-discovery__state auth-discovery__state--empty">
            <div className="auth-discovery__state-icon">
              <IconCompass size={36} />
            </div>
            <strong>{provinceId ? t.emptyTitle : t.pickTitle}</strong>
            <p>{provinceId ? t.emptyBody : t.pickBody}</p>
          </div>
        )}
      </div>
      {data?.expandedToProvince ? (
        <p className="auth-discovery__message" role="status">
          {t.expanded}
        </p>
      ) : null}
    </section>
  );
}
