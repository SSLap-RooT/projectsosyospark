'use client';

import { Button } from '@sosyospark/ui';
import type { District, Province } from '@sosyospark/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { buildDistrictPath, type Locale, type Messages } from '../locale';
import { AuthApiError, listDistricts, listProvinces, selectInitialLocation } from './api';
import { LocationCombobox } from './location-combobox';
import { authPath } from './routes';

export interface OnboardingLocationProps {
  locale: Locale;
  messages: Messages;
}

export function OnboardingLocation({ locale, messages }: OnboardingLocationProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextIntent = searchParams.get('next');
  const m = messages.onboarding;
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [loading, setLoading] = useState(true);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listProvinces()
      .then((response) => {
        if (active) {
          setProvinces(response.provinces);
        }
      })
      .catch(() => {
        if (active) {
          setError(m.saveError);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [m.saveError]);

  useEffect(() => {
    if (!provinceId) {
      setDistricts([]);
      setDistrictId('');
      return;
    }

    let active = true;
    setDistrictsLoading(true);
    setDistrictId('');
    listDistricts(provinceId)
      .then((response) => {
        if (active) {
          setDistricts(response.districts);
        }
      })
      .catch(() => {
        if (active) {
          setError(m.saveError);
        }
      })
      .finally(() => {
        if (active) {
          setDistrictsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [m.saveError, provinceId]);

  const provinceOptions = useMemo(
    () => provinces.map((province) => ({ value: province.id, label: province.name })),
    [provinces],
  );
  const districtOptions = useMemo(
    () => districts.map((district) => ({ value: district.id, label: district.name })),
    [districts],
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provinceId || !districtId) {
      setError(m.saveError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await selectInitialLocation({ provinceId, districtId });
      if (nextIntent === 'business') {
        router.replace(`${authPath(locale, 'organizationApply')}?type=business`);
      } else if (nextIntent === 'institution') {
        router.replace(`${authPath(locale, 'organizationApply')}?type=institution`);
      } else {
        router.replace(
          buildDistrictPath(locale, response.location.provinceSlug, response.location.districtSlug),
        );
      }
    } catch (err) {
      if (err instanceof AuthApiError && err.code === 'LOCATION_CHANGE_WAIT_REQUIRED') {
        setError(m.waitError);
      } else {
        setError(m.saveError);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit}>
      <section className="onboarding-location__hero" aria-label={m.welcomeTitle}>
        <div className="onboarding-location__pin" aria-hidden="true">
          <span />
        </div>
        <div>
          <h2>{m.welcomeTitle}</h2>
          <p>{m.locationBody}</p>
        </div>
      </section>

      <LocationCombobox
        label={m.provinceLabel}
        options={provinceOptions}
        value={provinceId}
        onValueChange={(value) => {
          setProvinceId(value);
          setDistrictId('');
          setDistricts([]);
        }}
        disabled={loading || saving}
        required
      />
      <LocationCombobox
        label={m.districtLabel}
        options={districtOptions}
        value={districtId}
        onValueChange={setDistrictId}
        placeholder={m.districtPlaceholder}
        disabled={!provinceId || districtsLoading || saving}
        required
      />

      {districtId ? (
        <h2>
          {provinces.find((p) => p.id === provinceId)?.name} ·{' '}
          {districts.find((d) => d.id === districtId)?.name}
        </h2>
      ) : null}
      <p className="onboarding-location__privacy">{m.privacyNote}</p>

      {error ? (
        <p className="auth-form__error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="auth-form__actions">
        <Button type="submit" loading={saving} disabled={loading || !provinceId || !districtId}>
          {saving ? m.saving : m.submit}
        </Button>
      </div>
    </form>
  );
}
