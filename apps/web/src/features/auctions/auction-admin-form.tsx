'use client';

import type {
  AdminAuction,
  AuctionCodeHolderBenefit,
  AuctionRequiredFacilities,
} from '@sosyospark/contracts/auctions';
import type { Event } from '@sosyospark/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { formatDate, formatTime } from '../../components/format';
import { IconClose, IconPlus } from '../../components/icons';
import { InlineAlert } from '../../components/ui';
import { adminAuctionPath } from '../auth/routes';
import { fetchEvents } from '../events/events-api';
import type { Locale } from '../locale';
import {
  businessFacilitiesCopy,
  type BusinessFacilityBooleanKey,
} from '../organizations/business-facilities';
import { createAuction, updateAuction } from './auctions-api';
import { FACILITY_BOOLS, categoryLabel, text, toDatetimeLocal } from './auction-shared';

const emptyBenefit = (): AuctionCodeHolderBenefit => ({ title: '', description: '' });

function facilitiesFrom(value: AuctionRequiredFacilities | undefined): AuctionRequiredFacilities {
  return { ...(value ?? {}) };
}

export function AuctionAdminForm({
  locale,
  existing,
  onSaved,
}: {
  locale: Locale;
  existing?: AdminAuction;
  onSaved?: (publicId: string) => void;
}) {
  const t = text[locale];
  const facilitiesCopy = businessFacilitiesCopy[locale];
  const steps = [t.stepOrg, t.stepRequirements, t.stepBenefits, t.stepAuction];
  const [step, setStep] = useState(0);
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [eventPublicId, setEventPublicId] = useState(existing?.eventPublicId ?? '');
  const [organizationDescription, setOrganizationDescription] = useState(
    existing?.organization.description ?? '',
  );
  const [minimumCapacity, setMinimumCapacity] = useState(existing?.minimumCapacity ?? 50);
  const [requiredParticipationCredits, setRequiredParticipationCredits] = useState(
    existing?.requiredParticipationCredits ?? 1,
  );
  const [requiredFacilities, setRequiredFacilities] = useState<AuctionRequiredFacilities>(
    facilitiesFrom(existing?.requiredFacilities),
  );
  const [benefits, setBenefits] = useState<AuctionCodeHolderBenefit[]>(
    existing?.codeHolderBenefits.length ? existing.codeHolderBenefits : [emptyBenefit()],
  );
  const [scope, setScope] = useState(existing?.scope ?? 'province');
  const [opensAt, setOpensAt] = useState(existing ? toDatetimeLocal(existing.opensAt) : '');
  const [closesAt, setClosesAt] = useState(existing ? toDatetimeLocal(existing.closesAt) : '');
  const [paymentWindowHours, setPaymentWindowHours] = useState(existing?.paymentWindowHours ?? 24);

  useEffect(() => {
    void fetchEvents({ limit: 30 })
      .then((result) => setEvents(result.events))
      .catch(() => undefined);
  }, []);

  const selectedEvent = events.find((item) => item.publicId === eventPublicId) ?? null;

  function toggleFacility(key: BusinessFacilityBooleanKey, on: boolean) {
    setRequiredFacilities((current) => {
      const next = { ...current };
      if (on) next[key] = true;
      else delete next[key];
      return next;
    });
  }

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (busy || step < 3) {
      if (step < 3) setStep((value) => Math.min(3, value + 1));
      return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      requiredParticipationCredits,
      scope: scope === 'district' ? ('district' as const) : ('province' as const),
      minimumCapacity,
      opensAt: new Date(opensAt).toISOString(),
      closesAt: new Date(closesAt).toISOString(),
      paymentWindowHours,
      organizationDescription: organizationDescription.trim(),
      requiredFacilities,
      codeHolderBenefits: benefits
        .map((item) => ({ title: item.title.trim(), description: item.description.trim() }))
        .filter((item) => item.title && item.description),
    };
    try {
      const saved = existing
        ? await updateAuction(existing.publicId, payload)
        : await createAuction({ ...payload, eventPublicId, requiredAmenitySlugs: [] });
      if (onSaved) onSaved(saved.publicId);
      else window.location.href = adminAuctionPath(locale, saved.publicId);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="ss-form ss-form--wizard auction-admin-form"
      onSubmit={(event) => void save(event)}
    >
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <ol className="ss-steps">
        {steps.map((label, index) => (
          <li key={label} className={index === step ? 'is-active' : index < step ? 'is-done' : ''}>
            {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <fieldset className="ss-fieldset">
          <label className="ss-label">
            Gerekli Katılım Hakkı
            <input
              type="number"
              min={1}
              step={1}
              required
              value={requiredParticipationCredits}
              disabled={existing?.participationLocked}
              onChange={(event) => setRequiredParticipationCredits(Number(event.target.value))}
            />
          </label>
          <p>
            İhaleye katılan her işletmeden bu kadar Katılım Hakkı geçici olarak ayrılır. Kazananın
            hakkı kullanılır, diğer işletmelerin hakları geri açılır.
          </p>
          {existing?.participationLocked ? (
            <p>İlk işletme katıldığı için gerekli Katılım Hakkı değiştirilemez.</p>
          ) : null}
          <legend>{t.stepOrg}</legend>
          <label className="ss-label">
            {t.event}
            <select
              name="eventPublicId"
              required
              disabled={Boolean(existing)}
              value={eventPublicId}
              suppressHydrationWarning
              onChange={(event) => setEventPublicId(event.target.value)}
            >
              <option value="">{t.event}</option>
              {events.map((item) => (
                <option key={item.publicId} value={item.publicId}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          {selectedEvent || existing ? (
            <dl className="auction-facts">
              <div>
                <dt>{t.eventDate}</dt>
                <dd suppressHydrationWarning>
                  {formatDate(
                    selectedEvent?.startsAt ?? existing?.organization.eventStartsAt,
                    locale,
                  )}
                </dd>
              </div>
              <div>
                <dt>{t.startTime}</dt>
                <dd suppressHydrationWarning>
                  {formatTime(
                    selectedEvent?.startsAt ?? existing?.organization.eventStartsAt,
                    locale,
                  )}
                </dd>
              </div>
              <div>
                <dt>{t.endTime}</dt>
                <dd suppressHydrationWarning>
                  {formatTime(selectedEvent?.endsAt ?? existing?.organization.eventEndsAt, locale)}
                </dd>
              </div>
              <div>
                <dt>{t.location}</dt>
                <dd>
                  {selectedEvent
                    ? `${selectedEvent.venueName}${selectedEvent.districtName ? ` · ${selectedEvent.districtName}` : ''} · ${selectedEvent.provinceName}`
                    : `${existing?.organization.venueName} · ${existing?.organization.provinceName}`}
                </dd>
              </div>
              <div>
                <dt>{t.estimatedAttendees}</dt>
                <dd>{selectedEvent?.capacity ?? existing?.organization.estimatedAttendees}</dd>
              </div>
              <div>
                <dt>{t.eventType}</dt>
                <dd>
                  {selectedEvent
                    ? categoryLabel(t, selectedEvent.category.slug, selectedEvent.category.nameKey)
                    : existing
                      ? categoryLabel(
                          t,
                          existing.organization.categorySlug,
                          existing.organization.categoryNameKey,
                        )
                      : '—'}
                </dd>
              </div>
            </dl>
          ) : null}
          <label className="ss-label">
            {t.orgDescription}
            <textarea
              rows={8}
              required={step === 0}
              minLength={40}
              value={organizationDescription}
              suppressHydrationWarning
              onChange={(event) => setOrganizationDescription(event.target.value)}
            />
            <span className="ss-help">{t.orgDescriptionHelp}</span>
          </label>
        </fieldset>
      ) : null}

      {step === 1 ? (
        <fieldset className="ss-fieldset">
          <legend>{t.stepRequirements}</legend>
          <label className="ss-label">
            {t.capacity}
            <input
              type="number"
              min={1}
              required
              value={minimumCapacity}
              suppressHydrationWarning
              onChange={(event) => setMinimumCapacity(Number(event.target.value))}
            />
          </label>
          <div className="auction-facility-picks">
            {FACILITY_BOOLS.map((key) => (
              <label key={key} className="auction-check-label">
                <input
                  type="checkbox"
                  checked={requiredFacilities[key] === true}
                  onChange={(event) => toggleFacility(key, event.target.checked)}
                />
                {facilitiesCopy.fields[key].on}
              </label>
            ))}
            <label className="ss-label">
              {facilitiesCopy.serviceType}
              <select
                value={requiredFacilities.serviceType ?? ''}
                suppressHydrationWarning
                onChange={(event) => {
                  const value = event.target.value;
                  setRequiredFacilities((current) => {
                    const next = { ...current };
                    if (value === 'SELF_SERVICE' || value === 'WAITER_SERVICE')
                      next.serviceType = value;
                    else delete next.serviceType;
                    return next;
                  });
                }}
              >
                <option value="">{facilitiesCopy.unspecified}</option>
                <option value="WAITER_SERVICE">{facilitiesCopy.service.WAITER_SERVICE}</option>
                <option value="SELF_SERVICE">{facilitiesCopy.service.SELF_SERVICE}</option>
              </select>
            </label>
          </div>
        </fieldset>
      ) : null}

      {step === 2 ? (
        <fieldset className="ss-fieldset">
          <legend>{t.stepBenefits}</legend>
          <p className="auction-doc__muted">{t.codeBenefitsNote}</p>
          <ul className="auction-repeat">
            {benefits.map((item, index) => (
              <li key={index}>
                <label className="ss-label">
                  {t.benefitTitle}
                  <input
                    value={item.title}
                    suppressHydrationWarning
                    onChange={(event) =>
                      setBenefits((current) =>
                        current.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, title: event.target.value } : row,
                        ),
                      )
                    }
                  />
                </label>
                <label className="ss-label">
                  {t.benefitDescription}
                  <textarea
                    rows={3}
                    value={item.description}
                    suppressHydrationWarning
                    onChange={(event) =>
                      setBenefits((current) =>
                        current.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, description: event.target.value } : row,
                        ),
                      )
                    }
                  />
                </label>
                {benefits.length > 1 ? (
                  <button
                    type="button"
                    className="ss-button ss-button--ghost ss-button--sm"
                    onClick={() =>
                      setBenefits((current) => current.filter((_, rowIndex) => rowIndex !== index))
                    }
                  >
                    <IconClose size={16} />
                    {t.removeBenefit}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="ss-button ss-button--secondary ss-button--sm"
            onClick={() => setBenefits((current) => [...current, emptyBenefit()])}
          >
            <IconPlus size={16} />
            {t.addBenefit}
          </button>
        </fieldset>
      ) : null}

      {step === 3 ? (
        <fieldset className="ss-fieldset">
          <legend>{t.stepAuction}</legend>
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.scope}
              <select
                value={scope}
                suppressHydrationWarning
                onChange={(event) =>
                  setScope(event.target.value === 'district' ? 'district' : 'province')
                }
              >
                <option value="province">{t.province}</option>
                <option value="district">{t.district}</option>
              </select>
            </label>
            <label className="ss-label">
              {t.opensAt}
              <input
                type="datetime-local"
                required
                value={opensAt}
                suppressHydrationWarning
                onChange={(event) => setOpensAt(event.target.value)}
              />
            </label>
            <label className="ss-label">
              {t.closesAt}
              <input
                type="datetime-local"
                required
                value={closesAt}
                suppressHydrationWarning
                onChange={(event) => setClosesAt(event.target.value)}
              />
            </label>
            {existing?.financialModel === 'legacy_money' ? (
              <label className="ss-label">
                {t.paymentHours}
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={paymentWindowHours}
                  suppressHydrationWarning
                  onChange={(event) => setPaymentWindowHours(Number(event.target.value))}
                />
              </label>
            ) : null}
          </div>
        </fieldset>
      ) : null}

      <div className="ss-form__actions">
        {step > 0 ? (
          <button
            type="button"
            className="ss-button ss-button--secondary"
            onClick={() => setStep((value) => Math.max(0, value - 1))}
          >
            {t.back}
          </button>
        ) : null}
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          {step < 3 ? t.next : t.save}
        </button>
      </div>
    </form>
  );
}
