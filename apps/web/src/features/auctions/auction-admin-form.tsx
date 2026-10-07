'use client';

import type {
  AdminAuction,
  AuctionCodeHolderBenefit,
  AuctionRequiredFacilities,
} from '@sosyospark/contracts/auctions';
import type { Event } from '@sosyospark/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatDate, formatTime } from '../../components/format';
import { IconClose, IconPlus } from '../../components/icons';
import { InlineAlert } from '../../components/ui';
import { adminAuctionPath } from '../auth/routes';
import { fetchEvents } from '../events/events-api';
import { type Locale } from '../locale';
import {
  businessFacilitiesCopy,
  type BusinessFacilityBooleanKey,
} from '../organizations/business-facilities';
import { createAuction, updateAuction } from './auctions-api';
import { adminAuctionCopy } from './admin-auction-copy';
import { FACILITY_BOOLS, categoryLabel, text } from './auction-shared';
import {
  hostingDateInput,
  hostingDateValue,
  hostingReviewCopy,
} from '../event-hosting/hosting-review';

/*
 * İhale oluşturma/düzenleme formu dört adımlı bir sihirbazdır. Adımlar
 * yalnızca görsel değildir: her adım kendi alanlarını doğrular, hatalıysa
 * ilerlemez. Aksi hâlde gizlenen adımdaki zorunlu alanlar tarayıcı
 * doğrulamasından kaçar ve kaydetme sunucudan genel bir hata ile dönerdi.
 */

const DESCRIPTION_MIN = 40;
const DESCRIPTION_MAX = 8000;
const BENEFIT_TITLE_MAX = 160;
const BENEFIT_DESCRIPTION_MAX = 1000;
const BENEFIT_MAX_COUNT = 20;
const CAPACITY_MAX = 1_000_000;
const PAYMENT_HOURS_MAX = 168;
const LAST_STEP = 3;

const emptyBenefit = (): AuctionCodeHolderBenefit => ({ title: '', description: '' });

function facilitiesFrom(value: AuctionRequiredFacilities | undefined): AuctionRequiredFacilities {
  return { ...(value ?? {}) };
}

/** Alan adı → hata mesajı. Alan adları girdilerin `name` özniteliğiyle aynıdır. */
type FieldErrors = Record<string, string>;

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
  const c = adminAuctionCopy[locale];
  const [eventSearch, setEventSearch] = useState('');
  const [eventCursor, setEventCursor] = useState<string | null>(null);
  const [eventLoading, setEventLoading] = useState(false);
  const [eventError, setEventError] = useState(false);
  const facilitiesCopy = businessFacilitiesCopy[locale];
  const steps = [t.stepOrg, t.stepRequirements, t.stepBenefits, t.stepAuction];
  const [step, setStep] = useState(0);
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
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
  const [opensAt, setOpensAt] = useState(existing ? hostingDateInput(existing.opensAt) : '');
  const [closesAt, setClosesAt] = useState(existing ? hostingDateInput(existing.closesAt) : '');
  const [paymentWindowHours, setPaymentWindowHours] = useState(existing?.paymentWindowHours ?? 24);
  const closedCorrection = Boolean(
    existing &&
    ['closed', 'payment_defaulted'].includes(existing.status) &&
    ['changes_requested', 'rejected'].includes(existing.approvalStatus),
  );
  const requirementsLocked = Boolean(
    existing && (existing.requirementsLocked || existing.status !== 'draft'),
  );

  const loadEvents = useCallback(async (cursor?: string) => {
    setEventLoading(true);
    setEventError(false);
    try {
      const result = await fetchEvents({ limit: 30, ...(cursor ? { cursor } : {}) });
      setEvents((current) => (cursor ? [...current, ...result.events] : result.events));
      setEventCursor(result.nextCursor);
    } catch {
      setEventError(true);
    } finally {
      setEventLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!existing) void loadEvents();
  }, [loadEvents, existing]);

  // Adım değişince hatalı alan görünür olduktan sonra odaklanır.
  useEffect(() => {
    if (!focusTarget) return;
    const field = document.querySelector<HTMLElement>(`[name="${focusTarget}"]`);
    field?.focus();
    setFocusTarget(null);
  }, [focusTarget, step]);

  const selectedEvent = events.find((item) => item.publicId === eventPublicId) ?? null;

  function toggleFacility(key: BusinessFacilityBooleanKey, on: boolean) {
    setRequiredFacilities((current) => {
      const next = { ...current };
      if (on) next[key] = true;
      else delete next[key];
      return next;
    });
  }

  /**
   * Adımın kendi alanlarını durumdan doğrular; gizli adımlar DOM'da olmadığı
   * için doğrulama girdilere değil state'e dayanır.
   */
  function validateStep(index: number): FieldErrors {
    const next: FieldErrors = {};
    if (index === 0) {
      if (!existing && !eventPublicId) next.eventPublicId = t.selectEvent;
      const description = organizationDescription.trim();
      if (!description) next.organizationDescription = t.requiredField;
      else if (description.length < DESCRIPTION_MIN)
        next.organizationDescription = t.descriptionTooShort;
      else if (description.length > DESCRIPTION_MAX)
        next.organizationDescription = t.descriptionTooShort;
    }
    if (index === 1) {
      if (!Number.isInteger(minimumCapacity) || minimumCapacity < 1)
        next.minimumCapacity = t.invalidNumber;
      else if (minimumCapacity > CAPACITY_MAX) next.minimumCapacity = t.capacityRange;
      if (!Number.isInteger(requiredParticipationCredits) || requiredParticipationCredits < 1)
        next.requiredParticipationCredits = t.creditsRange;
    }
    if (index === 2) {
      if (benefits.length > BENEFIT_MAX_COUNT) next.benefits = t.tooManyBenefits;
      else {
        for (const [position, benefit] of benefits.entries()) {
          const title = benefit.title.trim();
          const description = benefit.description.trim();
          // Tamamen boş satırlar kaydederken atlanır; yarım satır hatadır.
          if (!title && !description) continue;
          if (!title || !description) next.benefits = t.benefitIncomplete;
          else if (title.length > BENEFIT_TITLE_MAX) next.benefits = t.benefitTitleTooLong;
          else if (description.length > BENEFIT_DESCRIPTION_MAX)
            next.benefits = t.benefitDescriptionTooLong;
          if (next.benefits) {
            setFocusTarget(`benefit-title-${position}`);
            break;
          }
        }
      }
    }
    if (index === 3) {
      const opens = opensAt ? new Date(`${opensAt}:00+03:00`) : null;
      const closes = closesAt ? new Date(`${closesAt}:00+03:00`) : null;
      if (!opens || Number.isNaN(opens.getTime())) next.opensAt = t.invalidDates;
      if (!closes || Number.isNaN(closes.getTime())) next.closesAt = t.invalidDates;
      if (!next.opensAt && !next.closesAt && opens && closes && closes <= opens)
        next.closesAt = t.closesBeforeOpens;
      if (
        existing?.financialModel === 'legacy_money' &&
        (!Number.isInteger(paymentWindowHours) ||
          paymentWindowHours < 1 ||
          paymentWindowHours > PAYMENT_HOURS_MAX)
      )
        next.paymentWindowHours = t.paymentHoursRange;
    }
    return next;
  }

  function revealErrors(index: number, stepErrors: FieldErrors) {
    setErrors(stepErrors);
    if (index !== step) setStep(index);
    const field = Object.keys(stepErrors)[0];
    if (field) setFocusTarget(field);
  }

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (busy) return;
    setError(null);

    // "Devam" yalnızca açık adımı doğrular; kaydetmeden önce tüm adımlar
    // yeniden kontrol edilir, çünkü gizli adımların alanları DOM'da değildir.
    const currentErrors = validateStep(step);
    if (Object.keys(currentErrors).length > 0) {
      revealErrors(step, currentErrors);
      return;
    }
    if (step < LAST_STEP) {
      setErrors({});
      setStep(step + 1);
      return;
    }
    for (let index = 0; index < LAST_STEP; index += 1) {
      const stepErrors = validateStep(index);
      if (Object.keys(stepErrors).length > 0) {
        revealErrors(index, stepErrors);
        return;
      }
    }

    setBusy(true);
    setErrors({});
    const payload = {
      requiredParticipationCredits,
      scope: scope === 'district' ? ('district' as const) : ('province' as const),
      minimumCapacity,
      opensAt: hostingDateValue(opensAt),
      closesAt: hostingDateValue(closesAt),
      paymentWindowHours,
      organizationDescription: organizationDescription.trim(),
      requiredFacilities,
      codeHolderBenefits: benefits
        .map((item) => ({ title: item.title.trim(), description: item.description.trim() }))
        .filter((item) => item.title && item.description),
    };
    try {
      const saved = existing
        ? await updateAuction(existing.publicId, {
            ...payload,
            ...(existing.participationLocked ? { requiredParticipationCredits: undefined } : {}),
            ...(closedCorrection ? { opensAt: undefined, closesAt: undefined } : {}),
            ...(requirementsLocked
              ? {
                  scope: undefined,
                  minimumCapacity: undefined,
                  requiredFacilities: undefined,
                  codeHolderBenefits: undefined,
                  paymentWindowHours: undefined,
                }
              : {}),
          })
        : await createAuction({ ...payload, eventPublicId, requiredAmenitySlugs: [] });
      if (onSaved) onSaved(saved.publicId);
      else window.location.href = adminAuctionPath(locale, saved.publicId);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  function fieldError(name: string) {
    const message = errors[name];
    return message ? (
      <p className="auction-field-error" role="alert">
        {message}
      </p>
    ) : null;
  }

  return (
    <form
      className="ss-form ss-form--wizard auction-admin-form"
      noValidate
      onSubmit={(event) => void save(event)}
    >
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {closedCorrection ? <p>{hostingReviewCopy[locale].closedCorrection}</p> : null}
      {requirementsLocked ? <p>{hostingReviewCopy[locale].requirementsLocked}</p> : null}
      <ol className="ss-steps">
        {steps.map((label, index) => (
          <li
            key={label}
            className={index === step ? 'is-active' : index < step ? 'is-done' : ''}
            aria-current={index === step ? 'step' : undefined}
          >
            {label}
          </li>
        ))}
      </ol>
      <p className="adm-step-help">{c.stepHelp[step]}</p>
      {/* Alan hataları kendi başına duyurulur; bu özet yalnızca neden
          ilerlenmediğini açıklar, bu yüzden canlı bölge değildir. */}
      {Object.keys(errors).length > 0 ? <p className="auction-field-error">{t.fixErrors}</p> : null}

      {step === 0 ? (
        <fieldset className="ss-fieldset">
          <legend>{t.stepOrg}</legend>
          {!existing ? (
            <label className="ss-label">
              {c.eventSearch}
              <input
                type="search"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
              />
            </label>
          ) : null}
          {eventError ? (
            <InlineAlert>
              {t.error}{' '}
              <button
                type="button"
                className="ss-button ss-button--secondary"
                onClick={() => void loadEvents()}
              >
                {t.loading === 'Yükleniyor'
                  ? 'Yeniden dene'
                  : locale === 'de'
                    ? 'Erneut versuchen'
                    : 'Retry'}
              </button>
            </InlineAlert>
          ) : null}

          <label className="ss-label">
            {t.event}
            <select
              name="eventPublicId"
              required
              disabled={Boolean(existing)}
              value={eventPublicId}
              suppressHydrationWarning
              aria-invalid={Boolean(errors.eventPublicId)}
              onChange={(event) => setEventPublicId(event.target.value)}
            >
              <option value="">{t.event}</option>
              {existing ? (
                <option value={existing.eventPublicId}>{existing.eventTitle}</option>
              ) : null}
              {events
                .filter(
                  (item) =>
                    item.publicId === eventPublicId ||
                    item.title
                      .toLocaleLowerCase(locale)
                      .includes(eventSearch.toLocaleLowerCase(locale)),
                )
                .map((item) => (
                  <option key={item.publicId} value={item.publicId}>
                    {item.title}
                  </option>
                ))}
            </select>
          </label>
          {eventCursor && !existing ? (
            <button
              type="button"
              className="ss-button ss-button--secondary"
              disabled={eventLoading}
              onClick={() => void loadEvents(eventCursor)}
            >
              {eventLoading ? t.loading : t.loadMore}
            </button>
          ) : null}
          {fieldError('eventPublicId')}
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
              name="organizationDescription"
              rows={8}
              required
              value={organizationDescription}
              suppressHydrationWarning
              aria-invalid={Boolean(errors.organizationDescription)}
              onChange={(event) => setOrganizationDescription(event.target.value)}
            />
            <span className="ss-help">{t.orgDescriptionHelp}</span>
          </label>
          {fieldError('organizationDescription')}
        </fieldset>
      ) : null}

      {step === 1 ? (
        <fieldset className="ss-fieldset">
          <legend>{t.stepRequirements}</legend>
          <label className="ss-label">
            {t.capacity}
            <input
              name="minimumCapacity"
              type="number"
              min={1}
              max={CAPACITY_MAX}
              step={1}
              required
              value={minimumCapacity}
              disabled={requirementsLocked}
              suppressHydrationWarning
              aria-invalid={Boolean(errors.minimumCapacity)}
              onChange={(event) => setMinimumCapacity(Number(event.target.value))}
            />
            <span className="ss-help">{t.minCapacity.replace('{n}', String(minimumCapacity))}</span>
          </label>
          {fieldError('minimumCapacity')}
          <label className="ss-label">
            {t.credits}
            <input
              name="requiredParticipationCredits"
              type="number"
              min={1}
              step={1}
              required
              value={requiredParticipationCredits}
              disabled={existing?.participationLocked}
              suppressHydrationWarning
              aria-invalid={Boolean(errors.requiredParticipationCredits)}
              aria-describedby="auction-credits-help"
              onChange={(event) => setRequiredParticipationCredits(Number(event.target.value))}
            />
            <span className="ss-help" id="auction-credits-help">
              {t.creditsHelp}
            </span>
          </label>
          {existing?.participationLocked ? (
            <p className="auction-doc__muted">{t.creditsLocked}</p>
          ) : null}
          {fieldError('requiredParticipationCredits')}
          <div className="auction-facility-picks">
            {FACILITY_BOOLS.map((key) => (
              <label key={key} className="auction-check-label">
                <input
                  type="checkbox"
                  checked={requiredFacilities[key] === true}
                  disabled={requirementsLocked}
                  onChange={(event) => toggleFacility(key, event.target.checked)}
                />
                {facilitiesCopy.fields[key].on}
              </label>
            ))}
            <label className="ss-label">
              {facilitiesCopy.serviceType}
              <select
                value={requiredFacilities.serviceType ?? ''}
                disabled={requirementsLocked}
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
        <fieldset className="ss-fieldset" disabled={requirementsLocked}>
          <legend>{t.stepBenefits}</legend>
          <p className="auction-doc__muted">{t.codeBenefitsNote}</p>
          <ul className="auction-repeat">
            {benefits.map((item, index) => (
              <li key={index}>
                <label className="ss-label">
                  {t.benefitTitle}
                  <input
                    name={`benefit-title-${index}`}
                    maxLength={BENEFIT_TITLE_MAX}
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
                    name={`benefit-description-${index}`}
                    rows={3}
                    maxLength={BENEFIT_DESCRIPTION_MAX}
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
          {benefits.length < BENEFIT_MAX_COUNT ? (
            <button
              type="button"
              className="ss-button ss-button--secondary ss-button--sm"
              onClick={() => setBenefits((current) => [...current, emptyBenefit()])}
            >
              <IconPlus size={16} />
              {t.addBenefit}
            </button>
          ) : null}
          {fieldError('benefits')}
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
                disabled={requirementsLocked}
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
              {hostingReviewCopy[locale].opens}
              <input
                name="opensAt"
                type="datetime-local"
                required
                disabled={closedCorrection}
                value={opensAt}
                suppressHydrationWarning
                aria-invalid={Boolean(errors.opensAt)}
                onChange={(event) => setOpensAt(event.target.value)}
              />
            </label>
            <label className="ss-label">
              {hostingReviewCopy[locale].closes}
              <input
                name="closesAt"
                type="datetime-local"
                required
                disabled={closedCorrection}
                value={closesAt}
                suppressHydrationWarning
                aria-invalid={Boolean(errors.closesAt)}
                onChange={(event) => setClosesAt(event.target.value)}
              />
            </label>
            {existing?.financialModel === 'legacy_money' ? (
              <label className="ss-label">
                {t.paymentHours}
                <input
                  name="paymentWindowHours"
                  type="number"
                  min={1}
                  max={PAYMENT_HOURS_MAX}
                  value={paymentWindowHours}
                  disabled={requirementsLocked}
                  suppressHydrationWarning
                  aria-invalid={Boolean(errors.paymentWindowHours)}
                  onChange={(event) => setPaymentWindowHours(Number(event.target.value))}
                />
              </label>
            ) : null}
          </div>
          {fieldError('opensAt')}
          <p className="ss-label__hint">{hostingReviewCopy[locale].hint}</p>
          {fieldError('closesAt')}
          {fieldError('paymentWindowHours')}
        </fieldset>
      ) : null}

      {step === LAST_STEP ? (
        <aside className="adm-form-review">
          <h2>{c.review}</h2>
          <dl className="auction-facts">
            <div>
              <dt>{t.event}</dt>
              <dd>{selectedEvent?.title ?? existing?.eventTitle}</dd>
            </div>
            <div>
              <dt>{t.capacity}</dt>
              <dd>{minimumCapacity}</dd>
            </div>
            <div>
              <dt>{t.credits}</dt>
              <dd>{requiredParticipationCredits}</dd>
            </div>
            <div>
              <dt>{t.scope}</dt>
              <dd>{scope === 'province' ? t.province : t.district}</dd>
            </div>
          </dl>
          <p className="auction-doc__prose">{organizationDescription}</p>
        </aside>
      ) : null}
      <div className="ss-form__actions">
        {step > 0 ? (
          <button
            type="button"
            className="ss-button ss-button--secondary"
            onClick={() => {
              setErrors({});
              setError(null);
              setStep((value) => Math.max(0, value - 1));
            }}
          >
            {t.back}
          </button>
        ) : null}
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          {step < LAST_STEP ? t.next : t.save}
        </button>
      </div>
    </form>
  );
}
