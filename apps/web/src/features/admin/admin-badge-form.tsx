'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import {
  badgeRequirementTypeSchema,
  isFixedBadgeRequirement,
  requiresBadgeThreshold,
  type BadgeDefinition,
  type BadgeRequirementType,
} from '@sosyospark/contracts';
import { useId, useRef, useState, type FormEvent } from 'react';
import type { Locale } from '../locale';
import { createAdminBadge, updateAdminBadge, uploadAdminBadgeIcon } from './admin-api';
import {
  badgeDisplayText,
  badgeFormCopy,
  badgeGoal,
  badgeRequirementCopy,
} from './admin-badges-copy';
import styles from './admin-badges.module.css';
import { InlineAlert } from '../../components/ui';

export type BadgeFormAction = (action: () => Promise<unknown>, success: string) => Promise<boolean>;

export function AdminBadgeForm({
  badge,
  locale,
  busy,
  run,
  formId,
  showActions = true,
}: {
  badge?: BadgeDefinition;
  locale: Locale;
  busy: boolean;
  run: BadgeFormAction;
  /**
   * Çekmece altbilgisindeki kaydet düğmesi formu bu kimlikle gönderir.
   * Verilmezse form kendi düğmesini taşır.
   */
  formId?: string;
  showActions?: boolean;
}) {
  const t = badgeFormCopy[locale];
  const id = useId();
  const newSlug = useRef<string | null>(null);
  const createdBadge = useRef<BadgeDefinition | null>(null);
  const [icon, setIcon] = useState<File | null>(null);
  const [type, setType] = useState<BadgeRequirementType>(
    badge?.requirementType ?? 'event_attendance_count',
  );
  const [threshold, setThreshold] = useState(String(badge?.requirementThreshold ?? 1));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const initialName = badge ? badgeDisplayText(badge, locale, 'name') : '';
  const initialDescription = badge ? badgeDisplayText(badge, locale, 'description') : '';
  const requirement = badgeRequirementCopy[locale][type];
  const fixed = isFixedBadgeRequirement(type);
  // Koşulsuz rozette gereken sayı sorulmaz; sunucu da bu türde eşiği 1'e sabitler.
  const manual = !requiresBadgeThreshold(type);
  const count = fixed || manual ? 1 : Number(threshold);
  const validCount = Number.isInteger(count) && count >= 1 && count <= 10_000;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '');
    const description = String(data.get('description') ?? '');
    const nextErrors: Record<string, string> = {};
    // The existing edit contract permits empty localized text.
    if (!badge && !name.trim()) nextErrors.name = t.requiredName;
    if (!badge && !description.trim()) nextErrors.description = t.requiredDescription;
    if (!validCount) nextErrors.threshold = t.invalidThreshold;
    if (icon && !['image/jpeg', 'image/png'].includes(icon.type)) nextErrors.icon = t.invalidImage;
    if (icon && icon.size > 512 * 1024) nextErrors.icon = t.largeImage;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const first = form.elements.namedItem(Object.keys(nextErrors)[0]!);
      if (first instanceof HTMLElement) first.focus();
      return;
    }
    const ok = await run(async () => {
      const current = badge ?? createdBadge.current;
      let saved: BadgeDefinition;
      if (current) {
        saved = await updateAdminBadge(current.publicId, {
          name: { ...current.name, [locale]: name === initialName ? current.name[locale] : name },
          description: {
            ...current.description,
            [locale]:
              description === initialDescription ? current.description[locale] : description,
          },
          requirementType: type,
          requirementThreshold: count,
          active: badge ? data.get('active') === 'on' : current.active,
        });
      } else {
        // New records need an identifier, but it is not a user-facing form field.
        // Retain it across retries; existing badges' slugs are never updated.
        newSlug.current ??= `badge_${crypto.randomUUID().replaceAll('-', '')}`;
        saved = await createAdminBadge({
          slug: newSlug.current,
          category: 'event',
          name: { tr: name, en: name, de: name },
          description: { tr: description, en: description, de: description },
          requirementType: type,
          requirementThreshold: count,
        });
        createdBadge.current = saved;
      }
      if (icon) await uploadAdminBadgeIcon(saved.publicId, icon);
    }, t.saved);
    if (ok && !badge) {
      newSlug.current = null;
      createdBadge.current = null;
      setIcon(null);
      form.reset();
      setType('event_attendance_count');
      setThreshold('1');
    }
  }

  return (
    <form
      {...(formId ? { id: formId } : {})}
      className="ss-form ss-form--wide"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <fieldset className={styles.section} disabled={busy}>
        <legend>{t.details}</legend>
        <label className="ss-label">
          {t.name}
          <input
            name="name"
            defaultValue={initialName}
            required={!badge}
            placeholder={t.namePlaceholder}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={`${id}-name-hint${errors.name ? ` ${id}-name-error` : ''}`}
          />
        </label>
        <p id={`${id}-name-hint`} className={styles.hint}>
          {t.nameHint}
        </p>
        {errors.name ? (
          <p role="alert" id={`${id}-name-error`}>
            {errors.name}
          </p>
        ) : null}
        <label className="ss-label">
          {t.description}
          <textarea
            name="description"
            defaultValue={initialDescription}
            required={!badge}
            rows={2}
            placeholder={t.descriptionPlaceholder}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? `${id}-description-error` : undefined}
          />
        </label>
        {errors.description ? (
          <p role="alert" id={`${id}-description-error`}>
            {errors.description}
          </p>
        ) : null}
      </fieldset>
      <fieldset className={styles.section} disabled={busy}>
        <legend>{t.icon}</legend>
        <label className="ss-label">
          {t.selectImage}
          <input
            name="icon"
            type="file"
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            aria-invalid={Boolean(errors.icon)}
            onChange={(event) => setIcon(event.target.files?.[0] ?? null)}
          />
        </label>
        <UploadGuidance kind="badge" locale={locale} />
        {errors.icon ? <InlineAlert>{errors.icon}</InlineAlert> : null}
      </fieldset>
      <fieldset className={`${styles.section} ${styles.condition}`} disabled={busy}>
        <legend>{t.condition}</legend>
        <div className="ss-form__grid ss-form__grid--2">
          <label className="ss-label">
            {t.requirement}
            <select
              name="requirementType"
              value={type}
              onChange={(event) => {
                const parsed = badgeRequirementTypeSchema.safeParse(event.target.value);
                if (parsed.success) setType(parsed.data);
              }}
              aria-describedby={`${id}-requirement-hint`}
            >
              {badgeRequirementTypeSchema.options.map((value) => (
                <option key={value} value={value}>
                  {badgeRequirementCopy[locale][value].label}
                </option>
              ))}
            </select>
          </label>
          {!manual ? (
            <label className="ss-label">
              {t.threshold}
              <input
                name="threshold"
                type="number"
                min={1}
                max={10_000}
                step={1}
                required
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                aria-invalid={Boolean(errors.threshold)}
                aria-describedby={`${id}-threshold-hint${errors.threshold ? ` ${id}-threshold-error` : ''}`}
              />
            </label>
          ) : null}
        </div>
        <p id={`${id}-requirement-hint`} className={styles.hint}>
          {requirement.help}
        </p>
        {!manual ? (
          <p id={`${id}-threshold-hint`} className={styles.hint}>
            {t.conditionHelp}
          </p>
        ) : null}
        {validCount ? <strong aria-live="polite">{badgeGoal(locale, type, count)}</strong> : null}
        {errors.threshold ? (
          <p role="alert" id={`${id}-threshold-error`}>
            {errors.threshold}
          </p>
        ) : null}
      </fieldset>
      {badge ? (
        <>
          <label className="ss-check">
            <input
              type="checkbox"
              name="active"
              disabled={busy}
              defaultChecked={badge.active}
              aria-describedby={`${id}-active-hint`}
            />
            {t.activeLabel}
          </label>
          <p className={styles.hint} id={`${id}-active-hint`}>
            {t.activeHelp}
          </p>
        </>
      ) : null}
      {showActions ? (
        <div className={`ss-form__actions ${styles.actions}`}>
          <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
            {busy ? t.saving : badge ? t.save : t.add}
          </button>
        </div>
      ) : null}
    </form>
  );
}

export function AdminBadgeIconForm({
  badge,
  locale,
  busy,
  run,
  formId,
  showActions = true,
}: {
  badge: BadgeDefinition;
  locale: Locale;
  busy: boolean;
  run: BadgeFormAction;
  /** Çekmece altbilgisindeki yükleme düğmesi formu bu kimlikle gönderir. */
  formId?: string;
  showActions?: boolean;
}) {
  const t = badgeFormCopy[locale];
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  return (
    <form
      {...(formId ? { id: formId } : {})}
      className="ss-form ss-form--wide"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        setError(null);
        const input = event.currentTarget.elements.namedItem('icon');
        const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
        if (!(file instanceof File) || file.size === 0) {
          setError(t.chooseImage);
          return;
        }
        if (!['image/jpeg', 'image/png'].includes(file.type)) {
          setError(t.invalidImage);
          return;
        }
        if (file.size > 512 * 1024) {
          setError(t.largeImage);
          return;
        }
        void run(() => uploadAdminBadgeIcon(badge.publicId, file), t.uploaded);
      }}
    >
      <label className="ss-label" htmlFor={`${id}-icon`}>
        {t.icon}
      </label>
      <input
        ref={fileInput}
        id={`${id}-icon`}
        hidden
        name="icon"
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        disabled={busy}
        onChange={(event) => {
          setFileName(event.target.files?.[0]?.name ?? '');
          setError(null);
        }}
      />
      <div className={styles.filePicker}>
        <button
          type="button"
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          aria-describedby={`${id}-file-name ${id}-icon-hint${error ? ` ${id}-icon-error` : ''}`}
          aria-invalid={Boolean(error)}
        >
          {t.selectImage}
        </button>
        <span id={`${id}-file-name`} className={styles.hint} aria-live="polite">
          {fileName || t.noImageSelected}
        </span>
      </div>
      <UploadGuidance id={`${id}-icon-hint`} kind="badge" locale={locale} />
      {error ? (
        <div id={`${id}-icon-error`}>
          <InlineAlert>{error}</InlineAlert>
        </div>
      ) : null}
      {showActions ? (
        <div className={`ss-form__actions ${styles.actions}`}>
          <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
            {t.upload}
          </button>
        </div>
      ) : null}
    </form>
  );
}
