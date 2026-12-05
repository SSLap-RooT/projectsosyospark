'use client';

import { useEffect, useState } from 'react';
import {
  pharmacyListingSchema,
  type District,
  type PharmacyListing,
  type Province,
} from '@sosyospark/contracts';
import { IconClock, IconMapPin, IconPhone, IconPlusCircle } from '../../components/icons';
import { PageHeader } from '../../components/ui';
import { listDistricts, listProvinces } from '../auth/api';
import { readDiscoveryLocation } from '../auth/discovery-location-preference';
import type { Locale } from '../locale';
import { pharmacyCopy } from './pharmacy-copy';
import { OFFICIAL_PHARMACY_LIST, PHARMACY_PROVIDER } from './pharmacy-data';
import styles from './pharmacy-list.module.css';

export function PharmacyList({
  locale,
  initialProvince = '',
  initialDistrict = '',
}: {
  locale: Locale;
  initialProvince?: string;
  initialDistrict?: string;
}) {
  const t = pharmacyCopy[locale];
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvinceId] = useState(initialProvince);
  const [districtId, setDistrictId] = useState(initialDistrict);
  const [loadedDistrictFor, setLoadedDistrictFor] = useState('');
  const [listing, setListing] = useState<PharmacyListing | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const city = provinces.find((entry) => entry.id === provinceId);
  const district = districts.find((entry) => entry.id === districtId);

  useEffect(() => {
    let active = true;
    void listProvinces()
      .then(({ provinces: choices }) => {
        if (!active) return;
        const saved = readDiscoveryLocation();
        setProvinces(choices);
        setProvinceId(
          (selected) =>
            selected ||
            (choices.some((entry) => entry.id === saved?.provinceId)
              ? (saved?.provinceId ?? '')
              : ''),
        );
        if (!initialProvince && saved?.districtId) {
          setDistrictId((selected) => selected || saved.districtId || '');
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [initialProvince, retry]);

  useEffect(() => {
    if (!provinceId) return;
    let active = true;
    void listDistricts(provinceId)
      .then(({ districts: choices }) => {
        if (!active) return;
        setDistricts(choices);
        setLoadedDistrictFor(provinceId);
        setDistrictId((selected) =>
          choices.some((entry) => entry.id === selected) ? selected : '',
        );
      })
      .catch(() => {
        if (active) {
          setDistricts([]);
          setDistrictId('');
          setLoadedDistrictFor(provinceId);
        }
      });
    return () => {
      active = false;
    };
  }, [provinceId, retry]);

  useEffect(() => {
    setListing(null);
    if (!city || (districtId && loadedDistrictFor !== city.id)) return;
    const query = new URLSearchParams({ city: city.slug });
    if (district) query.set('district', district.slug);
    const controller = new AbortController();
    let inflight = false;
    const update = async () => {
      if (inflight || document.visibilityState === 'hidden') return;
      inflight = true;
      setError(false);
      try {
        const response = await fetch(`/nobetci-eczaneler/veri?${query}`, {
          credentials: 'omit',
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
        });
        if (!response.ok) throw new Error('Pharmacies unavailable');
        const data = pharmacyListingSchema.parse(await response.json());
        if (!controller.signal.aborted) setListing(data);
      } catch {
        if (!controller.signal.aborted) {
          setListing(null);
          setError(true);
        }
      } finally {
        inflight = false;
      }
    };
    void update();
    const interval = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [city, district, districtId, loadedDistrictFor, retry]);

  const format = new Intl.DateTimeFormat(t.dateLocale, {
    timeZone: 'Europe/Istanbul',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const now = Date.now();
  const entries = (listing?.pharmacies ?? [])
    .filter((entry) => !entry.dutyEnd || Date.parse(entry.dutyEnd) > now)
    .sort(
      (a, b) =>
        (a.dutyStart ? Date.parse(a.dutyStart) : Infinity) -
          (b.dutyStart ? Date.parse(b.dutyStart) : Infinity) || a.name.localeCompare(b.name, 'tr'),
    );
  const notice = error
    ? t.unavailable
    : !city
      ? t.select
      : !listing
        ? t.loading
        : listing.status === 'official_empty'
          ? t.empty
          : entries.length === 0
            ? t.pending
            : null;

  return (
    <div className={`ss-page ${styles.page}`}>
      <div className={styles.intro}>
        <PageHeader title={t.title} lead={t.description} />
      </div>
      <div className={styles.filters}>
        <label>
          <span>{t.province}</span>
          <select
            value={provinceId}
            onChange={(event) => {
              setProvinceId(event.target.value);
              setLoadedDistrictFor('');
              setDistricts([]);
              setDistrictId('');
            }}
          >
            <option value="">{t.select}</option>
            {provinces.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t.district}</span>
          <select
            value={districtId}
            disabled={!city || loadedDistrictFor !== provinceId}
            onChange={(event) => setDistrictId(event.target.value)}
          >
            <option value="">{t.all}</option>
            {districts.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.statusBar}>
        <p className={styles.note}>
          {t.source} · <a href={PHARMACY_PROVIDER}>Eczane Adresi</a>
          {' · '}
          <a href={OFFICIAL_PHARMACY_LIST}>{t.official}</a>
        </p>
        {listing?.fetchedAt ? (
          <p className={`${styles.note} ${styles.line}`}>
            <IconClock size={16} />
            {t.checked}{' '}
            <time dateTime={listing.fetchedAt}>{format.format(new Date(listing.fetchedAt))}</time>
          </p>
        ) : null}
      </div>
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
      {error || listing?.status === 'pending' ? (
        <button
          type="button"
          className="ss-button ss-button--secondary"
          onClick={() => {
            setError(false);
            setRetry((value) => value + 1);
          }}
        >
          {t.retry}
        </button>
      ) : null}
      {entries.length > 0 ? <p className={styles.note}>{t.callFirst}</p> : null}
      {listing?.truncated ? <p role="status">{t.partial}</p> : null}
      <ul className={styles.cards}>
        {entries.map((entry) => (
          <li key={entry.id} className={styles.card}>
            <div className={styles.cardHeader}>
              <span className={styles.pharmacyIcon} aria-hidden="true">
                <IconPlusCircle size={22} />
              </span>
              <span className="ss-tag ss-tag--brand">
                {!entry.dutyStart
                  ? t.unknown
                  : Date.parse(entry.dutyStart) <= now
                    ? t.active
                    : t.upcoming}
              </span>
            </div>
            <h2>{entry.name}</h2>
            <p className={styles.line}>
              <IconMapPin size={18} />{' '}
              <span>
                <strong>{entry.district}</strong>
                <br />
                {entry.address || t.addressMissing}
              </span>
            </p>
            {entry.dutyStart && entry.dutyEnd ? (
              <p className={`${styles.note} ${styles.line}`}>
                <IconClock size={16} />{' '}
                {format.formatRange(new Date(entry.dutyStart), new Date(entry.dutyEnd))}
              </p>
            ) : null}
            {entry.phoneE164 ? (
              <a
                className={`ss-button ss-button--secondary ${styles.phone}`}
                href={`tel:${entry.phoneE164}`}
              >
                <IconPhone size={18} /> {entry.phone || entry.phoneE164}
              </a>
            ) : (
              <p className={styles.phone}>{entry.phone || t.phoneMissing}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
