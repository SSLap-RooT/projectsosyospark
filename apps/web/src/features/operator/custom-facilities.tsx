'use client';

import { useState } from 'react';
import { IconPlus, IconTrash } from '../../components/icons';
import type { Locale } from '../locale';

const copy = {
  tr: {
    title: 'Diğer imkanlar ve hizmetler',
    help: 'Önerilerden seçin veya kendi imkanınızı yazın. En fazla 20 özel imkan ekleyebilirsiniz.',
    label: 'Özel imkan',
    placeholder: 'Örneğin: Bisiklet park alanı',
    add: 'Ekle',
    remove: 'Kaldır',
    duplicate: 'Bu imkan zaten ekli.',
    limit: 'En fazla 20 özel imkan ekleyebilirsiniz.',
    suggestions: [
      'Erişilebilir giriş',
      'Otopark',
      'Evcil hayvan dostu',
      'Randevulu hizmet',
      'Yerinde hizmet',
      'Online hizmet',
      'Teslimat',
      'Kartla ödeme',
    ],
  },
  en: {
    title: 'Other facilities and services',
    help: 'Select a suggestion or enter your own. You can add up to 20 custom facilities.',
    label: 'Custom facility',
    placeholder: 'For example: Bicycle parking',
    add: 'Add',
    remove: 'Remove',
    duplicate: 'This facility is already included.',
    limit: 'You can add up to 20 custom facilities.',
    suggestions: [
      'Accessible entrance',
      'Parking',
      'Pet friendly',
      'By appointment',
      'On-site service',
      'Online service',
      'Delivery',
      'Card payments',
    ],
  },
  de: {
    title: 'Weitere Ausstattung und Dienstleistungen',
    help: 'Vorschlag wählen oder eigenen Eintrag ergänzen. Bis zu 20 eigene Merkmale sind möglich.',
    label: 'Eigenes Merkmal',
    placeholder: 'Zum Beispiel: Fahrradstellplätze',
    add: 'Hinzufügen',
    remove: 'Entfernen',
    duplicate: 'Dieses Merkmal ist bereits vorhanden.',
    limit: 'Bis zu 20 eigene Merkmale sind möglich.',
    suggestions: [
      'Barrierefreier Eingang',
      'Parkplätze',
      'Haustierfreundlich',
      'Nach Termin',
      'Vor-Ort-Service',
      'Online-Service',
      'Lieferung',
      'Kartenzahlung',
    ],
  },
} as const;

export function CustomFacilities({
  locale,
  values,
  onChange,
  disabled,
}: {
  locale: Locale;
  values: string[];
  onChange: (values: string[]) => void;
  disabled: boolean;
}) {
  const t = copy[locale];
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  function add(label: string) {
    const clean = label.trim();
    if (!clean || disabled) return;
    if (
      values.some(
        (item) =>
          item.normalize('NFKC').toLocaleLowerCase('tr-TR') ===
          clean.normalize('NFKC').toLocaleLowerCase('tr-TR'),
      )
    ) {
      setError(t.duplicate);
      return;
    }
    if (values.length >= 20) {
      setError(t.limit);
      return;
    }
    onChange([...values, clean]);
    setValue('');
    setError(null);
  }
  return (
    <fieldset className="ss-fieldset" disabled={disabled}>
      <legend>{t.title}</legend>
      <p className="ss-form__note">{t.help}</p>
      <div className="biz-facility-suggestions">
        {t.suggestions
          .filter((label) => !values.includes(label))
          .map((label) => (
            <button
              key={label}
              type="button"
              className="ss-button ss-button--secondary ss-button--sm"
              onClick={() => add(label)}
              disabled={values.length >= 20}
            >
              <IconPlus size={16} />
              {label}
            </button>
          ))}
      </div>
      <div className="biz-facility-add">
        <label className="ss-label">
          {t.label}
          <input
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add(value);
              }
            }}
            maxLength={60}
            placeholder={t.placeholder}
            aria-invalid={Boolean(error)}
          />
        </label>
        <button
          type="button"
          className="ss-button ss-button--secondary"
          onClick={() => add(value)}
          disabled={!value.trim() || values.length >= 20}
        >
          {t.add}
        </button>
      </div>
      {error ? (
        <p role="alert" className="ss-form__note">
          {error}
        </p>
      ) : null}
      {values.length ? (
        <ul className="biz-custom-facilities">
          {values.map((label) => (
            <li key={label}>
              <span>{label}</span>
              <button
                type="button"
                className="ss-ibtn"
                aria-label={`${label}: ${t.remove}`}
                onClick={() => {
                  onChange(values.filter((item) => item !== label));
                  setError(null);
                }}
              >
                <IconTrash size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}
