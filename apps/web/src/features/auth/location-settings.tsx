'use client';

import type {
  District,
  LocationChangeRequest,
  Province,
  UserLocation,
} from '@sosyospark/contracts';
import { Button } from '@sosyospark/ui';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Locale, Messages } from '../locale';
import {
  AuthApiError,
  cancelLocationChangeRequest,
  changeLocation,
  getPendingLocationChangeRequest,
  listDistricts,
  listProvinces,
} from './api';
import { LocationCombobox } from './location-combobox';
import { InlineAlert } from '../../components/ui';

export interface LocationSettingsProps {
  locale: Locale;
  messages: Messages;
  initialLocation: UserLocation | null;
}

export function LocationSettings({ locale, messages, initialLocation }: LocationSettingsProps) {
  const m = messages.locationSettings;
  const formMessages = messages.onboarding;
  const [pendingRequest, setPendingRequest] = useState<LocationChangeRequest | null>(null);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [loading, setLoading] = useState(true);
  const [requestLoading, setRequestLoading] = useState(true);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nextChangeAt, setNextChangeAt] = useState(initialLocation?.nextLocationChangeAt ?? null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    listProvinces()
      .then((response) => {
        if (active) setProvinces(response.provinces);
      })
      .catch(() => {
        if (active) setError(formMessages.saveError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formMessages.saveError]);

  useEffect(() => {
    let active = true;
    getPendingLocationChangeRequest()
      .then((response) => {
        if (active) setPendingRequest(response.request);
      })
      .catch(() => {
        if (active) setError(m.loadError);
      })
      .finally(() => {
        if (active) setRequestLoading(false);
      });
    return () => {
      active = false;
    };
  }, [m.loadError]);

  useEffect(() => {
    if (!provinceId) {
      setDistricts([]);
      setDistrictId('');
      return;
    }

    let active = true;
    setDistrictsLoading(true);
    listDistricts(provinceId)
      .then((response) => {
        if (active) setDistricts(response.districts);
      })
      .catch(() => {
        if (active) setError(formMessages.saveError);
      })
      .finally(() => {
        if (active) setDistrictsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formMessages.saveError, provinceId]);

  const provinceOptions = useMemo(
    () => provinces.map((province) => ({ value: province.id, label: province.name })),
    [provinces],
  );
  const districtOptions = useMemo(
    () => districts.map((district) => ({ value: district.id, label: district.name })),
    [districts],
  );
  const waitDays = nextChangeAt
    ? Math.max(0, Math.ceil((new Date(nextChangeAt).getTime() - now) / 86_400_000))
    : 0;
  const waitText = m.waitWarning.replace('{days}', String(waitDays));
  const formDisabled =
    requestLoading || pendingRequest !== null || !initialLocation || waitDays > 0;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formDisabled || saving) return;
    if (!provinceId || !districtId) {
      setError(formMessages.saveError);
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await changeLocation({ provinceId, districtId });
      setPendingRequest(response.request);
      setNotice(m.success);
    } catch (err) {
      if (err instanceof AuthApiError && err.code === 'LOCATION_CHANGE_WAIT_REQUIRED') {
        const next = err.details?.nextLocationChangeAt;
        if (typeof next === 'string') setNextChangeAt(next);
        setNow(Date.now());
        const days = err.details?.waitDays;
        setError(
          m.waitWarning.replace('{days}', String(typeof days === 'number' ? days : waitDays)),
        );
      } else if (err instanceof AuthApiError && err.code === 'LOCATION_CHANGE_REQUEST_PENDING') {
        setError(m.pendingError);
      } else if (
        err instanceof AuthApiError &&
        err.code === 'LOCATION_CHANGE_REQUEST_SAME_LOCATION'
      ) {
        setError(m.sameLocationError);
      } else if (err instanceof AuthApiError && err.code === 'LOCATION_RELATION_INVALID') {
        setError(m.relationError);
      } else {
        setError(formMessages.saveError);
      }
    } finally {
      setSaving(false);
    }
  }

  async function onCancel() {
    setCancelling(true);
    setError(null);
    setNotice(null);
    try {
      await cancelLocationChangeRequest();
      setPendingRequest(null);
      setProvinceId('');
      setDistrictId('');
      setNotice(m.cancelled);
    } catch {
      setError(m.cancelError);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="auth-profile">
      <section className="auth-profile__section">
        <h3>{m.currentTitle}</h3>
        {initialLocation ? (
          <p>
            <strong>
              {initialLocation.provinceName} / {initialLocation.districtName}
            </strong>
          </p>
        ) : (
          <p>{m.empty}</p>
        )}
      </section>

      <p className="auth-profile__summary">{m.policyNote}</p>
      {waitDays > 0 ? <InlineAlert tone="warning">{waitText}</InlineAlert> : null}

      {pendingRequest ? (
        <section className="auth-profile__section">
          <h3>{m.pendingTitle}</h3>
          <p>{m.pendingLead}</p>
          <dl className="auth-profile__dl">
            <div>
              <dt>{m.currentLabel}</dt>
              <dd>
                {pendingRequest.current.provinceName} / {pendingRequest.current.districtName}
              </dd>
            </div>
            <div>
              <dt>{m.requestedLabel}</dt>
              <dd>
                {pendingRequest.requested.provinceName} / {pendingRequest.requested.districtName}
              </dd>
            </div>
            <div>
              <dt>{m.statusLabel}</dt>
              <dd>{m.pendingStatus}</dd>
            </div>
            <div>
              <dt>{m.requestDateLabel}</dt>
              <dd>{formatDate(pendingRequest.createdAt, locale)}</dd>
            </div>
          </dl>
          <div className="auth-form__actions">
            <Button
              type="button"
              variant="secondary"
              loading={cancelling}
              disabled={saving || cancelling}
              onClick={() => void onCancel()}
            >
              {cancelling ? m.cancelling : m.cancel}
            </Button>
          </div>
        </section>
      ) : null}

      <form className="auth-form" onSubmit={onSubmit}>
        <h3>{m.changeTitle}</h3>
        <LocationCombobox
          label={m.newProvinceLabel}
          options={provinceOptions}
          value={provinceId}
          onValueChange={(value) => {
            setProvinceId(value);
            setDistrictId('');
            setDistricts([]);
          }}
          disabled={loading || saving || formDisabled}
          required
        />
        <LocationCombobox
          label={m.newDistrictLabel}
          options={districtOptions}
          value={districtId}
          onValueChange={setDistrictId}
          placeholder={provinceId ? formMessages.districtLabel : formMessages.districtPlaceholder}
          disabled={!provinceId || districtsLoading || saving || formDisabled}
          required
        />
        {notice ? <p className="auth-form__success">{notice}</p> : null}
        {error ? (
          <p className="auth-form__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="auth-form__actions">
          <Button
            type="submit"
            loading={saving}
            disabled={
              loading || requestLoading || formDisabled || !provinceId || !districtId || saving
            }
          >
            {saving ? m.saving : m.submit}
          </Button>
        </div>
      </form>
    </div>
  );
}

function formatDate(iso: string, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}
